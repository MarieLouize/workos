import {
  CONTENT_METRICS,
  contentDraftSchema,
  type ContentDraft,
  type ContentMetric,
} from '@workos/core';
import {
  buildContentPrompt,
  createLlmProvider,
  deterministicContentDraft,
  extractJsonObject,
  type ArtifactFact,
} from '@workos/llm';
import type { CareerProfileRow, ContentPieceRow, ContextFactRow, Json, SignalRow } from '@workos/db';
import { HttpError } from '../errors.js';
import { serviceClient } from '../supabase.js';
import { providerConfig } from './llm-config.js';
import { enforceTokenBudget, enforceUsage, incrementUsage } from './usage.js';

function objectRecord(value: Json | null | undefined): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function stringList(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    : [];
}

async function loadCareerProfile(orgId: string, careerProfileId: string): Promise<CareerProfileRow> {
  const { data, error } = await serviceClient()
    .schema('workos').from('career_profiles')
    .select('*')
    .eq('id', careerProfileId)
    .eq('org_id', orgId)
    .maybeSingle();
  if (error) throw new HttpError(500, 'career_profile_lookup_failed', error.message);
  if (!data) throw new HttpError(404, 'career_profile_not_found', 'Career profile not found');
  return data;
}

function valueText(value: Json): string {
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const text = (value as Record<string, Json | undefined>).text;
    if (typeof text === 'string') return text;
  }
  return JSON.stringify(value);
}

function rankFacts(rows: ContextFactRow[], topic: string): ArtifactFact[] {
  const topicText = topic.toLowerCase();
  return rows
    .filter((row) => row.kind !== 'voice')
    .map((row) => {
      const value = valueText(row.value);
      const tokens = [...new Set(`${row.key} ${value}`.toLowerCase().split(/[^a-z0-9]+/).filter((token) => token.length > 3))];
      const overlap = tokens.filter((token) => topicText.includes(token)).length;
      return {
        fact: {
          id: row.id,
          kind: row.kind,
          key: row.key,
          value,
          verified: row.verified,
          evidence: row.evidence,
        } satisfies ArtifactFact,
        score: overlap + (row.verified ? 3 : 0),
      };
    })
    .sort((a, b) => b.score - a.score)
    .map((entry) => entry.fact)
    .slice(0, 40);
}

async function loadContent(orgId: string, contentId: string): Promise<ContentPieceRow> {
  const { data, error } = await serviceClient()
    .schema('workos').from('content_pieces')
    .select('*')
    .eq('id', contentId)
    .eq('org_id', orgId)
    .maybeSingle();
  if (error) throw new HttpError(500, 'content_lookup_failed', error.message);
  if (!data) throw new HttpError(404, 'content_not_found', 'Content piece not found');
  return data;
}

async function loadSignal(orgId: string, signalId: string): Promise<SignalRow> {
  const { data, error } = await serviceClient()
    .schema('workos').from('signals')
    .select('*')
    .eq('id', signalId)
    .eq('org_id', orgId)
    .maybeSingle();
  if (error) throw new HttpError(500, 'signal_lookup_failed', error.message);
  if (!data) throw new HttpError(404, 'signal_not_found', 'Signal not found');
  return data;
}

async function audit(input: {
  orgId: string;
  userId: string;
  action: string;
  entityId: string;
  after?: unknown;
}) {
  await serviceClient().schema('workos').from('audit_log').insert({
    org_id: input.orgId,
    actor_id: input.userId,
    action: input.action,
    entity_type: 'content_piece',
    entity_id: input.entityId,
    after: (input.after ?? null) as never,
  });
}

export interface GenerateContentInput {
  orgId: string;
  userId: string;
  topic: string;
  platform: string;
  format: string;
  signalId?: string;
  careerProfileId?: string;
}

export async function generateContent(input: GenerateContentInput): Promise<ContentPieceRow> {
  await enforceUsage(input.orgId, 'generations');
  await enforceTokenBudget(input.orgId);

  const signal = input.signalId ? await loadSignal(input.orgId, input.signalId) : null;

  let careerProfileId = input.careerProfileId;
  if (!careerProfileId) {
    const { data, error } = await serviceClient()
      .schema('workos').from('career_profiles')
      .select('id')
      .eq('org_id', input.orgId)
      .order('created_at', { ascending: true })
      .limit(1)
      .maybeSingle();
    if (error) throw new HttpError(500, 'career_lookup_failed', error.message);
    if (!data) throw new HttpError(409, 'no_career_profile', 'Create a career profile first');
    careerProfileId = data.id;
  }

  const careerProfile = await loadCareerProfile(input.orgId, careerProfileId);
  const { data: factRows, error: factsError } = await serviceClient()
    .schema('workos').from('context_facts')
    .select('*')
    .eq('org_id', input.orgId)
    .eq('career_profile_id', careerProfileId)
    .limit(250);
  if (factsError) throw new HttpError(500, 'context_lookup_failed', factsError.message);

  const allFacts = factRows ?? [];
  const facts = rankFacts(allFacts, `${input.topic} ${signal?.title ?? ''}`);
  if (facts.length === 0) {
    throw new HttpError(409, 'no_context', 'Add factual context before drafting content');
  }

  const voiceSamples = allFacts
    .filter((fact) => fact.kind === 'voice')
    .map((fact) => valueText(fact.value))
    .slice(0, 5);

  const publishing = objectRecord(careerProfile.publishing_context);
  const brand = {
    audience: typeof publishing.audience === 'string' ? publishing.audience : undefined,
    positioning:
      (typeof publishing.positioning === 'string' ? publishing.positioning : undefined) ??
      careerProfile.summary ??
      careerProfile.headline ??
      undefined,
    pillars: stringList(publishing.pillars),
    platforms: stringList(publishing.platforms),
    cadence: typeof publishing.cadence === 'string' ? publishing.cadence : undefined,
    guardrails: typeof publishing.guardrails === 'string' ? publishing.guardrails : undefined,
  };

  const prompt = buildContentPrompt({
    topic: input.topic,
    platform: input.platform,
    format: input.format,
    signal: signal
      ? { title: signal.title, body: signal.body, url: signal.url, source: signal.source }
      : null,
    facts,
    voiceSamples,
    brand,
  });

  const config = providerConfig();
  const provider = createLlmProvider(config);
  const usedProvider = provider.name;
  const usedModel = provider.model ?? 'template-v1';

  let draft: ContentDraft | null = null;
  let llmStatus: 'succeeded' | 'failed' | 'fallback' = 'fallback';
  let llmError: string | null = null;
  let usage = { inputTokens: 0, outputTokens: 0, costUsd: 0 };
  let latencyMs = 0;

  if (provider.name !== 'deterministic') {
    try {
      const result = await provider.complete({
        system: prompt.system,
        messages: [{ role: 'user', content: prompt.user }],
        maxTokens: 1800,
        temperature: 0.45,
        task: prompt.task,
        promptVersion: prompt.promptVersion,
        json: true,
      });
      usage = result.usage;
      latencyMs = result.latencyMs;

      const parsed = contentDraftSchema.safeParse(extractJsonObject(result.text));
      if (parsed.success) {
        const validIds = new Set(facts.map((fact) => fact.id));
        const cited = parsed.data.factIds.filter((id) => validIds.has(id));
        if (cited.length > 0) {
          draft = { ...parsed.data, factIds: cited };
          llmStatus = 'succeeded';
        } else {
          llmError = 'Model cited no known context facts';
          llmStatus = 'failed';
        }
      } else {
        llmError = `Model output failed validation: ${parsed.error.issues.map((issue) => issue.message).join('; ')}`;
        llmStatus = 'failed';
      }
    } catch (error) {
      llmError = error instanceof Error ? error.message : String(error);
      llmStatus = 'failed';
    }
  }

  if (!draft) {
    draft = contentDraftSchema.parse(
      deterministicContentDraft({
        topic: input.topic,
        platform: input.platform,
        format: input.format,
        signal: signal
          ? { title: signal.title, body: signal.body, url: signal.url, source: signal.source }
          : null,
        facts,
        voiceSamples,
      }),
    );
    if (llmStatus !== 'failed') llmStatus = 'fallback';
  }

  const { data: piece, error: insertError } = await serviceClient()
    .schema('workos').from('content_pieces')
    .insert({
      org_id: input.orgId,
      career_profile_id: careerProfileId,
      signal_id: signal?.id ?? null,
      format: input.format as ContentPieceRow['format'],
      platform: input.platform as ContentPieceRow['platform'],
      body: draft.body,
      status: 'draft',
      expected_outcome: ({
        angle: draft.angle,
        metric: draft.expectedOutcome.metric,
        target: draft.expectedOutcome.target,
      }) as NonNullable<Json>,
      decision_note: draft.angle,
      angle: draft.angle,
      fact_ids: draft.factIds,
      model: usedModel,
      prompt_version: prompt.promptVersion,
      created_by: input.userId,
    })
    .select('*')
    .single();

  if (insertError) throw new HttpError(500, 'content_create_failed', insertError.message);

  await serviceClient().schema('workos').from('llm_runs').insert({
    org_id: input.orgId,
    task: prompt.task,
    provider: usedProvider,
    model: usedModel,
    prompt_version: prompt.promptVersion,
    input_tokens: usage.inputTokens,
    output_tokens: usage.outputTokens,
    cost_usd: usage.costUsd,
    latency_ms: latencyMs,
    status: llmStatus,
    error: llmError,
    trace: {
      platform: input.platform,
      format: input.format,
      angle: draft.angle,
      factIds: draft.factIds,
      signalId: signal?.id ?? null,
      fallback: llmStatus !== 'succeeded',
    } as unknown as NonNullable<Json>,
    created_by: input.userId,
  });

  await incrementUsage(input.orgId, {
    generations: 1,
    tokens: usage.inputTokens + usage.outputTokens,
  });

  if (signal) {
    await serviceClient()
      .schema('workos').from('signals')
      .update({ status: 'used' })
      .eq('id', signal.id)
      .eq('org_id', input.orgId);
  }

  await audit({
    orgId: input.orgId,
    userId: input.userId,
    action: 'content.drafted',
    entityId: piece.id,
    after: {
      platform: piece.platform,
      format: piece.format,
      provider: usedProvider,
      model: usedModel,
      factCount: draft.factIds.length,
    },
  });

  return piece;
}

export async function approveContent(input: {
  orgId: string;
  contentId: string;
  userId: string;
}): Promise<ContentPieceRow> {
  const piece = await loadContent(input.orgId, input.contentId);
  if (piece.status === 'posted' || piece.status === 'measured') {
    throw new HttpError(409, 'content_already_posted', 'This content has already been posted');
  }

  const { data, error } = await serviceClient()
    .schema('workos').from('content_pieces')
    .update({
      status: 'approved',
      approved_by: input.userId,
      approved_at: new Date().toISOString(),
    })
    .eq('id', piece.id)
    .eq('org_id', input.orgId)
    .select('*')
    .single();
  if (error) throw new HttpError(500, 'content_approve_failed', error.message);

  await audit({ orgId: input.orgId, userId: input.userId, action: 'content.approved', entityId: piece.id });
  return data;
}

export async function updateContent(input: {
  orgId: string;
  contentId: string;
  userId: string;
  body?: string;
  scheduledFor?: string | null;
}): Promise<ContentPieceRow> {
  const piece = await loadContent(input.orgId, input.contentId);
  const patch: Record<string, unknown> = {};

  if (input.body !== undefined) {
    if (piece.status === 'posted' || piece.status === 'measured') {
      throw new HttpError(409, 'content_already_posted', 'Posted content cannot be edited');
    }
    patch.body = input.body;
    patch.status = 'draft';
    patch.approved_by = null;
    patch.approved_at = null;
  }

  if (input.scheduledFor !== undefined) {
    if (input.scheduledFor === null) {
      patch.scheduled_for = null;
      patch.status = piece.status === 'scheduled' ? 'approved' : piece.status;
    } else {
      const date = new Date(input.scheduledFor);
      if (Number.isNaN(date.getTime())) throw new HttpError(400, 'invalid_schedule', 'Invalid schedule date');
      patch.scheduled_for = date.toISOString();
      patch.status = 'scheduled';
    }
  }

  if (Object.keys(patch).length === 0) return piece;

  const { data, error } = await serviceClient()
    .schema('workos').from('content_pieces')
    .update(patch as never)
    .eq('id', piece.id)
    .eq('org_id', input.orgId)
    .select('*')
    .single();
  if (error) throw new HttpError(500, 'content_update_failed', error.message);

  await audit({ orgId: input.orgId, userId: input.userId, action: 'content.updated', entityId: piece.id, after: patch });
  return data;
}

export async function markContentPosted(input: {
  orgId: string;
  contentId: string;
  userId: string;
  url: string;
}): Promise<ContentPieceRow> {
  const piece = await loadContent(input.orgId, input.contentId);
  if (piece.status !== 'approved' && piece.status !== 'scheduled') {
    throw new HttpError(409, 'content_not_ready', 'Approve or schedule content before marking it posted');
  }

  const { data, error } = await serviceClient()
    .schema('workos').from('content_pieces')
    .update({
      status: 'posted',
      posted_url: input.url,
      posted_at: new Date().toISOString(),
      approved_by: piece.approved_by ?? input.userId,
      approved_at: piece.approved_at ?? new Date().toISOString(),
    })
    .eq('id', piece.id)
    .eq('org_id', input.orgId)
    .select('*')
    .single();
  if (error) throw new HttpError(500, 'content_post_failed', error.message);

  await audit({
    orgId: input.orgId,
    userId: input.userId,
    action: 'content.posted',
    entityId: piece.id,
    after: { url: input.url },
  });
  return data;
}

export async function captureContentMetrics(input: {
  orgId: string;
  contentId: string;
  userId: string;
  metrics: Partial<Record<ContentMetric, number>>;
}): Promise<ContentPieceRow> {
  const piece = await loadContent(input.orgId, input.contentId);
  if (piece.status !== 'posted' && piece.status !== 'measured') {
    throw new HttpError(409, 'content_not_posted', 'Mark the content posted before capturing metrics');
  }

  const capturedAt = new Date().toISOString();
  const rows = Object.entries(input.metrics)
    .filter((entry): entry is [ContentMetric, number] => {
      const [metric, value] = entry;
      return (
        (CONTENT_METRICS as readonly string[]).includes(metric) &&
        typeof value === 'number' &&
        Number.isFinite(value) &&
        value >= 0
      );
    })
    .map(([metric, value]) => ({
      org_id: input.orgId,
      content_piece_id: piece.id,
      metric,
      value,
      captured_at: capturedAt,
    }));

  if (rows.length === 0) throw new HttpError(400, 'no_metrics', 'Provide at least one metric');

  const { error } = await serviceClient().schema('workos').from('post_metrics').insert(rows);
  if (error) throw new HttpError(500, 'metrics_insert_failed', error.message);

  const { data, error: updateError } = await serviceClient()
    .schema('workos').from('content_pieces')
    .update({ status: 'measured' })
    .eq('id', piece.id)
    .eq('org_id', input.orgId)
    .select('*')
    .single();
  if (updateError) throw new HttpError(500, 'content_update_failed', updateError.message);

  await audit({
    orgId: input.orgId,
    userId: input.userId,
    action: 'content.metrics_captured',
    entityId: piece.id,
    after: input.metrics,
  });
  return data;
}
