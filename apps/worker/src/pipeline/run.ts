import {
  dedupeHash,
  emptyRunStats,
  isEmeaFriendly,
  scoreJob,
  searchProfileConfigSchema,
  sourceCatalogConfigs,
  type RunStats,
  type ScoreResult,
  type SearchProfileConfig,
  type SourceRunStats,
} from '@workos/core';
import type { Json, ScrapeRunRow } from '@workos/db';
import { db } from '../env.js';
import { getSourceAdapter, SourceError, type RawJob } from '../sources/index.js';
import { mapLimit } from '../sources/http.js';
import { loadScoringProfile, type ScoringProfile } from './context.js';

interface ScoredJob {
  raw: RawJob;
  hash: string;
  result: ScoreResult;
}

function chunk<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    chunks.push(items.slice(index, index + size));
  }
  return chunks;
}

function normalizeRaw(raw: RawJob): RawJob | null {
  const title = raw.title?.trim();
  const company = raw.company?.trim();
  if (!title || !company) return null;
  return {
    ...raw,
    title: title.slice(0, 300),
    company: company.slice(0, 200),
    location: raw.location?.trim() || null,
    body: raw.body?.slice(0, 20_000) || null,
    tags: (raw.tags ?? []).slice(0, 30),
  };
}

function buildExplanation(result: ScoreResult): Json {
  const evidence = result.classification.scores.flatMap((entry) =>
    entry.evidence.map((item) => ({
      direction: entry.key,
      directionLabel: entry.label,
      field: item.field,
      term: item.term,
      weight: item.weight,
    })),
  );

  return {
    direction: result.classification.direction,
    label: result.classification.label,
    confidence: result.classification.confidence,
    evidence,
    directionScores: result.classification.scores,
    excludedBy: result.classification.excludedBy,
    seniority: result.classification.seniority,
    geo: {
      remote: result.classification.geo.remote,
      onsite: result.classification.geo.onsite,
      regions: result.classification.geo.regions,
      restricted: result.classification.geo.restricted,
    },
    scoreBreakdown: result.breakdown,
    matchedSkills: result.matchedSkills,
    exclusionReasons: result.exclusionReasons,
  } as unknown as Json;
}

function buildRationale(result: ScoreResult): string {
  const top = Object.entries(result.breakdown)
    .sort((a, b) => b[1].points - a[1].points)
    .slice(0, 2)
    .map(([component, value]) => `${component}: ${value.reason}`);

  return `Deterministic fit ${result.score}/100. ${top.join(' · ')}`;
}

async function getRunStatus(runId: string): Promise<string | null> {
  const { data } = await db().schema('workos').from('scrape_runs').select('status').eq('id', runId).maybeSingle();
  return data?.status ?? null;
}

async function updateRun(runId: string, patch: Record<string, unknown>): Promise<void> {
  const { error } = await db()
    .schema('workos').from('scrape_runs')
    .update(patch as never)
    .eq('id', runId);
  if (error) console.error(`[pipeline] could not update run ${runId}: ${error.message}`);
}

async function failRun(runId: string, message: string, stats: RunStats): Promise<void> {
  await updateRun(runId, {
    status: 'failed',
    error: message.slice(0, 2000),
    finished_at: new Date().toISOString(),
    stats,
  });
}

async function persistScoredJobs(input: {
  orgId: string;
  careerProfileId: string;
  runId: string;
  jobs: ScoredJob[];
}): Promise<{ inserted: number; updated: number }> {
  const { orgId, careerProfileId, runId, jobs } = input;
  if (jobs.length === 0) return { inserted: 0, updated: 0 };

  const hashes = jobs.map((job) => job.hash);
  const existing = new Map<string, string>();

  for (const hashesChunk of chunk(hashes, 50)) {
    const { data, error } = await db()
      .schema('workos').from('opportunities')
      .select('id,dedupe_hash')
      .eq('org_id', orgId)
      .eq('career_profile_id', careerProfileId)
      .in('dedupe_hash', hashesChunk);
    if (error) throw new Error(`Could not check duplicates: ${error.message}`);
    for (const row of data ?? []) existing.set(row.dedupe_hash, row.id);
  }

  const nowIso = new Date().toISOString();
  const rowsToInsert: Array<Record<string, unknown>> = [];
  const rowsToUpdate: ScoredJob[] = [];

  for (const job of jobs) {
    if (existing.has(job.hash)) rowsToUpdate.push(job);
    else rowsToInsert.push(buildRow(job, { orgId, careerProfileId, runId, nowIso }));
  }

  let inserted = 0;
  for (const rowsChunk of chunk(rowsToInsert, 40)) {
    const { data, error } = await db()
      .schema('workos').from('opportunities')
      .insert(rowsChunk as never)
      .select('id,dedupe_hash');
    if (error) throw new Error(`Could not insert opportunities: ${error.message}`);
    for (const row of data ?? []) existing.set(row.dedupe_hash, row.id);
    inserted += data?.length ?? 0;
  }

  let updated = 0;
  await mapLimit(rowsToUpdate, 4, async (job) => {
    const id = existing.get(job.hash);
    if (!id) return;
    const row = buildRow(job, { orgId, careerProfileId, runId, nowIso });
    delete row.status;
    delete row.discovered_at;
    const { error } = await db()
      .schema('workos').from('opportunities')
      .update(row as never)
      .eq('id', id)
      .eq('org_id', orgId);
    if (error) {
      console.error(`[pipeline] update failed for ${id}: ${error.message}`);
      return;
    }
    updated += 1;
  });

  const runItems: Array<Record<string, unknown>> = [];
  for (const job of jobs) {
    const opportunityId = existing.get(job.hash);
    if (!opportunityId) continue;
    runItems.push({
      org_id: orgId,
      run_id: runId,
      opportunity_id: opportunityId,
      fit_score: job.result.score,
      direction: job.result.classification.direction,
    });
  }

  for (const itemsChunk of chunk(runItems, 50)) {
    const { error } = await (db() as unknown as { schema: (name: string) => any })
      .schema('workos').from('scrape_run_items')
      .upsert(itemsChunk as never, { onConflict: 'run_id,opportunity_id' });
    if (error) throw new Error(`Could not write run items: ${error.message}`);
  }

  return { inserted, updated };
}

function buildRow(
  job: ScoredJob,
  meta: { orgId: string; careerProfileId: string; runId: string; nowIso: string },
): Record<string, unknown> {
  const { raw, result } = job;
  return {
    org_id: meta.orgId,
    career_profile_id: meta.careerProfileId,
    scrape_run_id: meta.runId,
    source: raw.source,
    external_id: raw.externalId,
    url: raw.url ?? null,
    title: raw.title,
    company: raw.company,
    location: raw.location ?? null,
    description: raw.body ?? null,
    geo_eligibility: result.classification.geo.regions[0] ?? 'unknown',
    salary_min: raw.salaryMin ?? null,
    salary_max: raw.salaryMax ?? null,
    currency: raw.currency ?? 'USD',
    seniority: result.classification.seniority.level,
    direction: result.classification.direction,
    direction_confidence: result.classification.confidence,
    explanation: buildExplanation(result),
    fit_score: result.score,
    fit_rationale: buildRationale(result),
    status: 'new',
    dedupe_hash: job.hash,
    raw: (raw.raw ?? {}) as Json,
    date_posted: raw.datePosted ?? null,
    discovered_at: meta.nowIso,
  };
}

async function scoreRawJobs(input: {
  rawJobs: RawJob[];
  config: SearchProfileConfig;
  profile: ScoringProfile;
  now: Date;
}): Promise<{ scored: ScoredJob[]; skipped: number }> {
  const byHash = new Map<string, ScoredJob>();
  let skipped = 0;

  for (const rawJob of input.rawJobs) {
    const raw = normalizeRaw(rawJob);
    if (!raw) {
      skipped += 1;
      continue;
    }

    const result = scoreJob({
      config: input.config,
      profile: input.profile,
      now: input.now,
      job: {
        title: raw.title,
        body: raw.body ?? '',
        location: raw.location ?? '',
        salaryMin: raw.salaryMin ?? null,
        datePosted: raw.datePosted ?? null,
        tags: raw.tags,
      },
    });

    if (!isEmeaFriendly(result.classification.geo)) {
      skipped += 1;
      continue;
    }

    if (result.hardExcluded || !result.classification.direction) {
      skipped += 1;
      continue;
    }

    const hash = await dedupeHash({
      company: raw.company,
      title: raw.title,
      location: raw.location ?? '',
    });
    const scored: ScoredJob = { raw, hash, result };
    const current = byHash.get(hash);
    if (!current || scored.result.score > current.result.score) {
      byHash.set(hash, scored);
    }
  }

  return { scored: [...byHash.values()], skipped };
}

/**
 * Execute one queued/retried scrape run against the frozen config snapshot.
 * Persists matched jobs, a per-run item ledger, and live progress stats.
 */
export async function runScrapeJob(runId: string): Promise<void> {
  const { data: run, error: runError } = await db()
    .schema('workos').from('scrape_runs')
    .select('*')
    .eq('id', runId)
    .maybeSingle();

  if (runError) throw new Error(`Could not load run: ${runError.message}`);
  if (!run) throw new Error(`Run ${runId} not found`);
  if (run.status !== 'queued' && run.status !== 'running') {
    console.log(`[pipeline] run ${runId} is ${run.status}; skipping`);
    return;
  }

  const parsedConfig = searchProfileConfigSchema.safeParse(run.config_snapshot);
  const stats = emptyRunStats();

  if (!parsedConfig.success) {
    await failRun(runId, `Stored config snapshot is invalid: ${parsedConfig.error.message}`, stats);
    return;
  }
  const config = parsedConfig.data;

  let searchProfile: { id: string; career_profile_id: string } | null = null;
  let careerProfileId: string;

  if (run.search_profile_id) {
    const { data, error } = await db()
      .schema('workos').from('search_profiles')
      .select('id,career_profile_id')
      .eq('id', run.search_profile_id)
      .maybeSingle();

    if (error) throw new Error(`Could not load search profile: ${error.message}`);
    if (!data) {
      await failRun(runId, 'Search profile was deleted before the run started', stats);
      return;
    }
    searchProfile = data;
    careerProfileId = data.career_profile_id;
  } else {
    const { data, error } = await db()
      .schema('workos').from('career_profiles')
      .select('id')
      .eq('org_id', run.org_id)
      .order('created_at', { ascending: true })
      .limit(1)
      .maybeSingle();

    if (error) throw new Error(`Could not load a career profile: ${error.message}`);
    if (!data) {
      await failRun(runId, 'No career profile exists for this organization', stats);
      return;
    }
    careerProfileId = data.id;
  }

  await updateRun(runId, {
    status: 'running',
    started_at: new Date().toISOString(),
    error: null,
    stats,
  });

  const scoringProfile = await loadScoringProfile(run.org_id, careerProfileId);
  const enabledSources = sourceCatalogConfigs();

  if (enabledSources.length === 0) {
    await failRun(runId, 'No backend sources are enabled', stats);
    return;
  }

  for (const source of enabledSources) {
    if ((await getRunStatus(runId)) === 'cancelled') {
      await updateRun(runId, {
        status: 'cancelled',
        finished_at: new Date().toISOString(),
        stats,
      });
      return;
    }

    const startedAt = Date.now();
    const sourceStats: SourceRunStats = {
      status: 'succeeded',
      fetched: 0,
      inserted: 0,
      updated: 0,
      skipped: 0,
      durationMs: 0,
    };

    try {
      const adapter = getSourceAdapter(source.type);
      if (!adapter) {
        throw new SourceError(source.type, `Source adapter "${source.type}" is not implemented`);
      }

      const rawJobs = await adapter.fetchJobs({
        orgId: run.org_id,
        config: source,
        limit: config.schedule.maxResults,
      });

      sourceStats.fetched = rawJobs.length;
      stats.fetched += rawJobs.length;
      stats.normalized += rawJobs.length;

      const { scored, skipped } = await scoreRawJobs({
        rawJobs,
        config,
        profile: scoringProfile,
        now: new Date(),
      });

      sourceStats.skipped += skipped;
      stats.skipped += skipped;

      if ((await getRunStatus(runId)) === 'cancelled') {
        await updateRun(runId, {
          status: 'cancelled',
          finished_at: new Date().toISOString(),
          stats,
        });
        return;
      }

      const persisted = await persistScoredJobs({
        orgId: run.org_id,
        careerProfileId,
        runId,
        jobs: scored,
      });

      sourceStats.inserted = persisted.inserted;
      sourceStats.updated = persisted.updated;
      stats.inserted += persisted.inserted;
      stats.updated += persisted.updated;

      for (const job of scored) {
        const direction = job.result.classification.direction;
        if (!direction) continue;
        stats.byDirection[direction] = (stats.byDirection[direction] ?? 0) + 1;
      }
    } catch (sourceError) {
      sourceStats.status = 'failed';
      sourceStats.error =
        sourceError instanceof Error ? sourceError.message.slice(0, 1000) : String(sourceError);
    }

    sourceStats.durationMs = Date.now() - startedAt;
    const previousSource = stats.sources[source.type];
    if (previousSource) {
      stats.sources[source.type] = {
        status:
          previousSource.status === 'failed' || sourceStats.status === 'failed'
            ? 'failed'
            : 'succeeded',
        fetched: previousSource.fetched + sourceStats.fetched,
        inserted: previousSource.inserted + sourceStats.inserted,
        updated: previousSource.updated + sourceStats.updated,
        skipped: previousSource.skipped + sourceStats.skipped,
        durationMs: previousSource.durationMs + sourceStats.durationMs,
        error: [previousSource.error, sourceStats.error].filter(Boolean).join('; ') || undefined,
      };
    } else {
      stats.sources[source.type] = sourceStats;
    }
    await updateRun(runId, { stats });
  }

  const status = await getRunStatus(runId);
  if (status === 'cancelled') return;

  const successfulSources = Object.values(stats.sources).filter(
    (source) => source.status === 'succeeded',
  );
  const failedSources = Object.entries(stats.sources).filter(
    ([, source]) => source.status === 'failed',
  );

  if (successfulSources.length === 0) {
    const error =
      failedSources.length > 0
        ? `All sources failed: ${failedSources.map(([name, source]) => `${name}: ${source.error}`).join('; ')}`
        : 'No source produced results';
    await failRun(runId, error, stats);
    return;
  }

  const error =
    failedSources.length > 0
      ? `Some sources failed: ${failedSources.map(([name, source]) => `${name}: ${source.error}`).join('; ')}`
      : null;

  await updateRun(runId, {
    status: 'completed',
    error,
    finished_at: new Date().toISOString(),
    stats,
  });

  if (searchProfile) {
    await db()
      .schema('workos').from('search_profiles')
      .update({ last_run_at: new Date().toISOString() })
      .eq('id', searchProfile.id);
  }
}
