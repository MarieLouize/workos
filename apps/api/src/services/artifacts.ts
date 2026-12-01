import {
  artifactContentSchema,
  auditArtifactContent,
  renderArtifactMarkdown,
  type ArtifactContent,
  type ArtifactKind,
  type GroundingFact,
  type GroundingReport,
} from '@workos/core';
import {
  buildArtifactPrompt,
  createLlmProvider,
  deterministicArtifactContent,
  extractJsonObject,
  type ArtifactFact,
} from '@workos/llm';
import type {
  ArtifactRow,
  CareerProfileRow,
  ContextFactRow,
  Json,
  OpportunityRow,
} from '@workos/db';
import { env } from '../env.js';
import { HttpError } from '../errors.js';
import { serviceClient } from '../supabase.js';
import { renderArtifactPdf } from './pdf.js';
import { providerConfig } from './llm-config.js';
import { enforceTokenBudget, enforceUsage, incrementUsage } from './usage.js';

export interface GenerateArtifactResult {
  artifact: ArtifactRow;
  grounding: GroundingReport;
  llm: { provider: string; model: string; status: 'succeeded' | 'failed' | 'fallback'; error: string | null };
}

export interface GenerateArtifactInput {
  orgId: string;
  opportunityId: string;
  kind: ArtifactKind;
  question?: string;
  baseArtifactId?: string;
  userId: string;
}

function factValue(value: Json): string {
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const record = value as Record<string, Json | undefined>;
    if (typeof record.text === 'string') return record.text;
  }
  return JSON.stringify(value);
}

function rankFacts(rows: ContextFactRow[], opportunity: OpportunityRow): ArtifactFact[] {
  const jobText = `${opportunity.title} ${opportunity.company} ${opportunity.description ?? ''}`.toLowerCase();

  return rows
    .filter((row) => row.kind !== 'voice')
    .map((row) => {
      const value = factValue(row.value);
      const tokens = [...new Set(`${row.key} ${value}`.toLowerCase().split(/[^a-z0-9]+/).filter((token) => token.length > 3))];
      const overlap = tokens.filter((token) => jobText.includes(token)).length;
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
    .slice(0, 60);
}

async function loadOpportunity(orgId: string, opportunityId: string): Promise<OpportunityRow> {
  const { data, error } = await serviceClient()
    .schema('workos').from('opportunities')
    .select('*')
    .eq('id', opportunityId)
    .eq('org_id', orgId)
    .maybeSingle();
  if (error) throw new HttpError(500, 'opportunity_lookup_failed', error.message);
  if (!data) throw new HttpError(404, 'opportunity_not_found', 'Opportunity not found');
  return data;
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

function contactOf(profile: CareerProfileRow) {
  const links =
    profile.links && typeof profile.links === 'object' && !Array.isArray(profile.links)
      ? Object.values(profile.links).filter((value): value is string => typeof value === 'string' && value.length > 0)
      : [];

  return {
    name: profile.name,
    email: profile.email ?? undefined,
    phone: profile.phone ?? undefined,
    location: profile.location ?? undefined,
    links,
  };
}

async function loadFacts(orgId: string, careerProfileId: string): Promise<ContextFactRow[]> {
  const { data, error } = await serviceClient()
    .schema('workos').from('context_facts')
    .select('*')
    .eq('org_id', orgId)
    .eq('career_profile_id', careerProfileId)
    .limit(250);
  if (error) throw new HttpError(500, 'context_lookup_failed', error.message);
  return data ?? [];
}

async function loadArtifact(orgId: string, artifactId: string): Promise<ArtifactRow> {
  const { data, error } = await serviceClient()
    .schema('workos').from('artifacts')
    .select('*')
    .eq('id', artifactId)
    .eq('org_id', orgId)
    .maybeSingle();
  if (error) throw new HttpError(500, 'artifact_lookup_failed', error.message);
  if (!data) throw new HttpError(404, 'artifact_not_found', 'Artifact not found');
  return data;
}


async function replaceClaims(input: {
  orgId: string;
  artifactId: string;
  grounding: GroundingReport;
  facts: GroundingFact[];
}): Promise<void> {
  const { error: deleteError } = await serviceClient()
    .schema('workos').from('artifact_claims')
    .delete()
    .eq('artifact_id', input.artifactId);
  if (deleteError) throw new HttpError(500, 'claims_update_failed', deleteError.message);

  if (input.grounding.claims.length === 0) return;
  const validIds = new Set(input.facts.map((fact) => fact.id));

  const { error } = await serviceClient().schema('workos').from('artifact_claims').insert(
    input.grounding.claims.map((claim) => ({
      org_id: input.orgId,
      artifact_id: input.artifactId,
      claim_text: claim.text,
      fact_id: claim.factIds.find((id) => validIds.has(id)) ?? null,
      support: claim.support,
      audit_note: claim.note,
    })),
  );
  if (error) throw new HttpError(500, 'claims_update_failed', error.message);
}

export async function generateArtifact(input: GenerateArtifactInput): Promise<GenerateArtifactResult> {
  await enforceUsage(input.orgId, 'generations');
  await enforceTokenBudget(input.orgId);
  const opportunity = await loadOpportunity(input.orgId, input.opportunityId);
  const careerProfile = await loadCareerProfile(input.orgId, opportunity.career_profile_id);
  const factRows = await loadFacts(input.orgId, opportunity.career_profile_id);

  if (factRows.length === 0) {
    throw new HttpError(
      409,
      'no_context',
      'Add and verify context facts before generating an artifact',
    );
  }

  const facts = rankFacts(factRows, opportunity);
  if (facts.length === 0) {
    throw new HttpError(409, 'no_usable_context', 'Add factual context (not only voice samples) before generating');
  }
  const groundingFacts: GroundingFact[] = facts.map((fact) => ({ ...fact }));

  let baseContent: unknown;
  if (input.baseArtifactId) {
    const base = await loadArtifact(input.orgId, input.baseArtifactId);
    const parsedBase = artifactContentSchema.safeParse(base.content);
    if (parsedBase.success) baseContent = parsedBase.data;
  }

  const prompt = buildArtifactPrompt({
    kind: input.kind,
    job: {
      title: opportunity.title,
      company: opportunity.company,
      location: opportunity.location,
      url: opportunity.url,
      body: opportunity.description,
      direction: opportunity.direction,
    },
    facts,
    question: input.question,
    baseContent,
  });

  const config = providerConfig();
  const provider = createLlmProvider(config);
  const usedProvider = provider.name;
  const usedModel = provider.model ?? 'template-v1';

  let content: ArtifactContent | null = null;
  let llmStatus: 'succeeded' | 'failed' | 'fallback' = 'fallback';
  let llmError: string | null = null;
  let usage = { inputTokens: 0, outputTokens: 0, costUsd: 0 };
  let latencyMs = 0;

  if (provider.name !== 'deterministic') {
    try {
      const result = await provider.complete({
        system: prompt.system,
        messages: [{ role: 'user', content: prompt.user }],
        maxTokens: input.kind === 'resume' ? 3200 : 1800,
        temperature: 0.2,
        task: prompt.task,
        promptVersion: prompt.promptVersion,
        json: true,
      });
      usage = result.usage;
      latencyMs = result.latencyMs;

      const parsed = artifactContentSchema.safeParse(extractJsonObject(result.text));
      if (parsed.success) {
        content = parsed.data;
        llmStatus = 'succeeded';
      } else {
        llmError = `Model output failed validation: ${parsed.error.issues.map((issue) => issue.message).join('; ')}`;
        llmStatus = 'failed';
      }
    } catch (error) {
      llmError = error instanceof Error ? error.message : String(error);
      llmStatus = 'failed';
    }
  }

  if (!content) {
    content = artifactContentSchema.parse(
      deterministicArtifactContent({
        kind: input.kind,
        job: {
          title: opportunity.title,
          company: opportunity.company,
          location: opportunity.location,
          url: opportunity.url,
          body: opportunity.description,
          direction: opportunity.direction,
        },
        facts,
        question: input.question,
      }),
    );
    if (llmStatus !== 'failed') llmStatus = 'fallback';
  }

  if (input.question) content = { ...content, question: input.question };
  content = { ...content, contact: contactOf(careerProfile) };

  const grounding = auditArtifactContent(content, groundingFacts);
  const status = grounding.unsupported > 0 ? 'needs_evidence' : 'draft';

  const { data: artifact, error: insertError } = await serviceClient()
    .schema('workos').from('artifacts')
    .insert({
      org_id: input.orgId,
      career_profile_id: opportunity.career_profile_id,
      opportunity_id: opportunity.id,
      kind: input.kind,
      status,
      title: content.title,
      content: content as unknown as NonNullable<Json>,
      content_markdown: renderArtifactMarkdown(content),
      model: usedModel,
      prompt_version: prompt.promptVersion,
      base_artifact_id: input.baseArtifactId ?? null,
      created_by: input.userId,
    })
    .select('*')
    .single();

  if (insertError) throw new HttpError(500, 'artifact_create_failed', insertError.message);

  await replaceClaims({
    orgId: input.orgId,
    artifactId: artifact.id,
    grounding,
    facts: groundingFacts,
  });

  const { error: runError } = await serviceClient().schema('workos').from('llm_runs').insert({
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
      grounding,
      factCount: facts.length,
      baseArtifactId: input.baseArtifactId ?? null,
      fallback: llmStatus !== 'succeeded',
    } as unknown as NonNullable<Json>,
    created_by: input.userId,
  });
  if (runError) console.error(`[artifacts] could not write llm_run: ${runError.message}`);

  await incrementUsage(input.orgId, {
    generations: 1,
    tokens: usage.inputTokens + usage.outputTokens,
  });

  await serviceClient().schema('workos').from('audit_log').insert({
    org_id: input.orgId,
    actor_id: input.userId,
    action: 'artifact.generated',
    entity_type: 'artifact',
    entity_id: artifact.id,
    after: { kind: artifact.kind, status: artifact.status, provider: usedProvider, model: usedModel },
  });

  return {
    artifact,
    grounding,
    llm: { provider: usedProvider, model: usedModel, status: llmStatus, error: llmError },
  };
}

export async function regenerateArtifact(input: {
  orgId: string;
  artifactId: string;
  userId: string;
}): Promise<GenerateArtifactResult> {
  const artifact = await loadArtifact(input.orgId, input.artifactId);
  if (!artifact.opportunity_id) {
    throw new HttpError(409, 'artifact_has_no_opportunity', 'This artifact is not linked to a job');
  }

  const content = artifactContentSchema.safeParse(artifact.content);
  return generateArtifact({
    orgId: input.orgId,
    opportunityId: artifact.opportunity_id,
    kind: artifact.kind as ArtifactKind,
    question: content.success ? content.data.question : undefined,
    baseArtifactId: artifact.id,
    userId: input.userId,
  });
}

export async function updateArtifactContent(input: {
  orgId: string;
  artifactId: string;
  content: ArtifactContent;
  userId: string;
}): Promise<{ artifact: ArtifactRow; grounding: GroundingReport }> {
  const artifact = await loadArtifact(input.orgId, input.artifactId);
  const careerProfile = await loadCareerProfile(input.orgId, artifact.career_profile_id);
  const factRows = await loadFacts(input.orgId, artifact.career_profile_id);
  const groundingFacts: GroundingFact[] = factRows.map((row) => ({
    id: row.id,
    kind: row.kind,
    key: row.key,
    value: row.value,
    verified: row.verified,
    evidence: row.evidence,
  }));

  const contentWithContact = { ...input.content, contact: contactOf(careerProfile) };
  const grounding = auditArtifactContent(contentWithContact, groundingFacts);
  const status = grounding.unsupported > 0 ? 'needs_evidence' : 'draft';

  const { data, error } = await serviceClient()
    .schema('workos').from('artifacts')
    .update({
      title: input.content.title,
      content: contentWithContact as unknown as NonNullable<Json>,
      content_markdown: renderArtifactMarkdown(contentWithContact),
      status,
      approved_by: null,
      approved_at: null,
    })
    .eq('id', artifact.id)
    .eq('org_id', input.orgId)
    .select('*')
    .single();

  if (error) throw new HttpError(500, 'artifact_update_failed', error.message);

  await replaceClaims({
    orgId: input.orgId,
    artifactId: artifact.id,
    grounding,
    facts: groundingFacts,
  });

  await serviceClient().schema('workos').from('audit_log').insert({
    org_id: input.orgId,
    actor_id: input.userId,
    action: 'artifact.updated',
    entity_type: 'artifact',
    entity_id: artifact.id,
    after: { status, groundingPassRate: grounding.passRate },
  });

  return { artifact: data, grounding };
}

export async function approveArtifact(input: {
  orgId: string;
  artifactId: string;
  userId: string;
}): Promise<ArtifactRow> {
  await loadArtifact(input.orgId, input.artifactId);

  const { data: claims, error } = await serviceClient()
    .schema('workos').from('artifact_claims')
    .select('support')
    .eq('artifact_id', input.artifactId);
  if (error) throw new HttpError(500, 'claims_lookup_failed', error.message);

  if ((claims ?? []).length === 0) {
    throw new HttpError(409, 'artifact_not_audited', 'Generate or save the artifact before approving');
  }

  const unsupported = (claims ?? []).filter((claim) => claim.support === 'unsupported').length;
  if (unsupported > 0) {
    throw new HttpError(
      409,
      'artifact_needs_evidence',
      `${unsupported} claim(s) still lack evidence. Fix them before approving.`,
    );
  }

  const { data, error: updateError } = await serviceClient()
    .schema('workos').from('artifacts')
    .update({
      status: 'approved',
      approved_by: input.userId,
      approved_at: new Date().toISOString(),
    })
    .eq('id', input.artifactId)
    .eq('org_id', input.orgId)
    .select('*')
    .single();

  if (updateError) throw new HttpError(500, 'artifact_approve_failed', updateError.message);

  await serviceClient().schema('workos').from('audit_log').insert({
    org_id: input.orgId,
    actor_id: input.userId,
    action: 'artifact.approved',
    entity_type: 'artifact',
    entity_id: input.artifactId,
  });

  return data;
}

export async function exportArtifactPdf(input: {
  orgId: string;
  artifactId: string;
  userId: string;
}): Promise<{ downloadUrl: string; path: string; expiresIn: number }> {
  const artifact = await loadArtifact(input.orgId, input.artifactId);
  if (artifact.status !== 'approved' && artifact.status !== 'exported') {
    throw new HttpError(409, 'artifact_not_approved', 'Approve the artifact before exporting');
  }

  const { data: claims, error: claimsError } = await serviceClient()
    .schema('workos').from('artifact_claims')
    .select('support')
    .eq('artifact_id', input.artifactId);
  if (claimsError) throw new HttpError(500, 'claims_lookup_failed', claimsError.message);
  if ((claims ?? []).some((claim) => claim.support === 'unsupported')) {
    throw new HttpError(409, 'artifact_needs_evidence', 'Unsupported claims block export');
  }

  const parsed = artifactContentSchema.safeParse(artifact.content);
  if (!parsed.success) {
    throw new HttpError(422, 'artifact_content_invalid', 'Artifact content is invalid');
  }

  const pdf = await renderArtifactPdf(parsed.data);
  const path = `${input.orgId}/${artifact.career_profile_id}/${artifact.id}.pdf`;

  const { error: uploadError } = await serviceClient()
    .storage.from('artifacts')
    .upload(path, pdf, { contentType: 'application/pdf', upsert: true });
  if (uploadError) throw new HttpError(500, 'export_upload_failed', uploadError.message);

  const { data: signed, error: signedError } = await serviceClient()
    .storage.from('artifacts')
    .createSignedUrl(path, 3600);
  if (signedError || !signed) {
    throw new HttpError(500, 'export_link_failed', signedError?.message ?? 'Could not sign URL');
  }

  await serviceClient()
    .schema('workos').from('artifacts')
    .update({ status: 'exported', storage_path: path })
    .eq('id', artifact.id)
    .eq('org_id', input.orgId);

  await serviceClient().schema('workos').from('audit_log').insert({
    org_id: input.orgId,
    actor_id: input.userId,
    action: 'artifact.exported',
    entity_type: 'artifact',
    entity_id: input.artifactId,
    after: { path },
  });

  return { downloadUrl: signed.signedUrl, path, expiresIn: 3600 };
}

export interface ArtifactDiff {
  hasBase: boolean;
  baseArtifactId: string | null;
  added: string[];
  removed: string[];
  addedCount: number;
  removedCount: number;
}

export async function diffArtifact(orgId: string, artifactId: string): Promise<ArtifactDiff> {
  const artifact = await loadArtifact(orgId, artifactId);

  let base: ArtifactRow | null = null;
  if (artifact.base_artifact_id) {
    base = await loadArtifact(orgId, artifact.base_artifact_id);
  } else if (artifact.opportunity_id) {
    const { data } = await serviceClient()
      .schema('workos').from('artifacts')
      .select('*')
      .eq('org_id', orgId)
      .eq('opportunity_id', artifact.opportunity_id)
      .eq('kind', artifact.kind)
      .lt('created_at', artifact.created_at)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    base = data ?? null;
  }

  if (!base) {
    return { hasBase: false, baseArtifactId: null, added: [], removed: [], addedCount: 0, removedCount: 0 };
  }

  const currentLines = (artifact.content_markdown ?? '').split('\n').filter(Boolean);
  const baseLines = (base.content_markdown ?? '').split('\n').filter(Boolean);
  const currentSet = new Set(currentLines);
  const baseSet = new Set(baseLines);

  const added = currentLines.filter((line) => !baseSet.has(line)).slice(0, 100);
  const removed = baseLines.filter((line) => !currentSet.has(line)).slice(0, 100);

  return {
    hasBase: true,
    baseArtifactId: base.id,
    added,
    removed,
    addedCount: added.length,
    removedCount: removed.length,
  };
}
