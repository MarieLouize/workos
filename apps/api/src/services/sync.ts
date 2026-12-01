import cronParser from 'cron-parser';
import type { Json, ScrapeRunRow, SyncRunRow, SyncScheduleRow } from '@workos/db';
import {
  DEFAULT_EMEA_PROFILE_NAME,
  defaultEmeaProfileConfig,
  emptyRunStats,
  searchProfileConfigSchema,
} from '@workos/core';
import { HttpError } from '../errors.js';
import { serviceClient } from '../supabase.js';
import { enforceUsage, incrementUsage } from './usage.js';

async function dispatchWorker(syncRunId: string): Promise<void> {
  const token = process.env.GITHUB_DISPATCH_TOKEN;
  if (!token) return;

  const repo = process.env.GITHUB_REPO ?? 'MarieLouize/workos';
  try {
    const response = await fetch(`https://api.github.com/repos/${repo}/dispatches`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        'Content-Type': 'application/json',
        'User-Agent': 'workos-api',
        'X-GitHub-Api-Version': '2022-11-28',
      },
      body: JSON.stringify({
        event_type: 'workos-sync',
        client_payload: { syncRunId },
      }),
      signal: AbortSignal.timeout(5_000),
    });

    if (!response.ok) {
      const body = (await response.text().catch(() => '')).slice(0, 200);
      console.error(`[sync] worker dispatch failed ${response.status}: ${body}`);
    }
  } catch (error) {
    console.error('[sync] worker dispatch failed', error);
  }
}

export function nextRunAt(cron: string, timezone: string, from = new Date()): Date | null {
  try {
    const interval = cronParser.parseExpression(cron, { currentDate: from, tz: timezone });
    return interval.next().toDate();
  } catch {
    return null;
  }
}

async function loadSchedule(orgId: string): Promise<SyncScheduleRow> {
  const { data, error } = await serviceClient()
    .schema('workos')
    .from('sync_schedule')
    .select('*')
    .eq('org_id', orgId)
    .maybeSingle();
  if (error) throw new HttpError(500, 'sync_schedule_lookup_failed', error.message);
  if (data) return data;

  const { data: created, error: insertError } = await serviceClient()
    .schema('workos')
    .from('sync_schedule')
    .insert({ org_id: orgId })
    .select('*')
    .single();

  if (insertError) {
    if (insertError.code === '23505') return loadSchedule(orgId);
    throw new HttpError(500, 'sync_schedule_create_failed', insertError.message);
  }
  return created;
}

export async function getSyncSchedule(orgId: string) {
  const schedule = await loadSchedule(orgId);
  const next = nextRunAt(schedule.cron, schedule.timezone);
  return {
    ...schedule,
    next_run_at: next ? next.toISOString() : null,
  };
}

export async function updateSyncSchedule(
  orgId: string,
  patch: { enabled?: boolean; cron?: string; timezone?: string; maxResults?: number },
) {
  const current = await loadSchedule(orgId);
  const cron = patch.cron ?? current.cron;
  const timezone = patch.timezone ?? current.timezone;
  if (!nextRunAt(cron, timezone)) {
    throw new HttpError(400, 'invalid_schedule', 'Cron expression or timezone is invalid');
  }

  const { data, error } = await serviceClient()
    .schema('workos')
    .from('sync_schedule')
    .update({
      enabled: patch.enabled ?? current.enabled,
      cron,
      timezone,
      max_results: patch.maxResults ?? current.max_results,
    })
    .eq('org_id', orgId)
    .select('*')
    .single();
  if (error) throw new HttpError(500, 'sync_schedule_update_failed', error.message);
  return {
    ...data,
    next_run_at: nextRunAt(data.cron, data.timezone)?.toISOString() ?? null,
  };
}

function aggregateStats(runs: ScrapeRunRow[]) {
  const totals = {
    profiles: runs.length,
    fetched: 0,
    inserted: 0,
    updated: 0,
    skipped: 0,
    byDirection: {} as Record<string, number>,
    sources: {} as Record<string, { status: string; fetched: number; inserted: number; updated: number; skipped: number; durationMs: number; error?: string }>,
  };

  for (const run of runs) {
    const stats = run.stats && typeof run.stats === 'object' && !Array.isArray(run.stats)
      ? (run.stats as Record<string, unknown>)
      : {};
    totals.fetched += Number(stats.fetched ?? 0);
    totals.inserted += Number(stats.inserted ?? 0);
    totals.updated += Number(stats.updated ?? 0);
    totals.skipped += Number(stats.skipped ?? 0);

    const byDirection = stats.byDirection && typeof stats.byDirection === 'object' && !Array.isArray(stats.byDirection)
      ? (stats.byDirection as Record<string, number>)
      : {};
    for (const [key, value] of Object.entries(byDirection)) {
      totals.byDirection[key] = (totals.byDirection[key] ?? 0) + Number(value ?? 0);
    }

    const sources = stats.sources && typeof stats.sources === 'object' && !Array.isArray(stats.sources)
      ? (stats.sources as Record<string, Record<string, unknown>>)
      : {};
    for (const [name, source] of Object.entries(sources)) {
      const current = totals.sources[name] ?? {
        status: 'succeeded',
        fetched: 0,
        inserted: 0,
        updated: 0,
        skipped: 0,
        durationMs: 0,
      };
      if (source.status === 'failed') current.status = 'failed';
      current.fetched += Number(source.fetched ?? 0);
      current.inserted += Number(source.inserted ?? 0);
      current.updated += Number(source.updated ?? 0);
      current.skipped += Number(source.skipped ?? 0);
      current.durationMs += Number(source.durationMs ?? 0);
      if (typeof source.error === 'string' && source.error) {
        current.error = [current.error, source.error].filter(Boolean).join('; ');
      }
      totals.sources[name] = current;
    }
  }

  return totals;
}

async function attachProfileNames(orgId: string, runs: ScrapeRunRow[]) {
  const ids = [...new Set(runs.map((run) => run.search_profile_id).filter((id): id is string => Boolean(id)))];
  if (ids.length === 0) {
    return runs.map((run) => ({
      ...run,
      profile_name: run.search_profile_id ? 'Deleted profile' : DEFAULT_EMEA_PROFILE_NAME,
    }));
  }

  const { data, error } = await serviceClient()
    .schema('workos')
    .from('search_profiles')
    .select('id,name')
    .eq('org_id', orgId)
    .in('id', ids);
  if (error) throw new HttpError(500, 'profile_lookup_failed', error.message);
  const names = new Map((data ?? []).map((profile) => [profile.id, profile.name]));
  return runs.map((run) => ({
    ...run,
    profile_name: run.search_profile_id
      ? names.get(run.search_profile_id) ?? 'Deleted profile'
      : DEFAULT_EMEA_PROFILE_NAME,
  }));
}

export async function getSyncState(orgId: string) {
  const schedule = await getSyncSchedule(orgId);
  const { data: recent, error } = await serviceClient()
    .schema('workos')
    .from('sync_runs')
    .select('*')
    .eq('org_id', orgId)
    .order('created_at', { ascending: false })
    .limit(5);
  if (error) throw new HttpError(500, 'sync_runs_lookup_failed', error.message);

  const latest = (recent ?? [])[0];
  let latestWithRuns: (SyncRunRow & { runs: Array<ScrapeRunRow & { profile_name: string }>; stats: ReturnType<typeof aggregateStats> }) | null = null;

  if (latest) {
    const { data: children, error: childError } = await serviceClient()
      .schema('workos')
      .from('scrape_runs')
      .select('*')
      .eq('org_id', orgId)
      .eq('sync_run_id', latest.id)
      .order('created_at', { ascending: true });
    if (childError) throw new HttpError(500, 'sync_children_lookup_failed', childError.message);
    const runs = await attachProfileNames(orgId, children ?? []);
    latestWithRuns = { ...latest, runs, stats: aggregateStats(runs) };
  }

  return {
    schedule,
    latest: latestWithRuns,
    recent: recent ?? [],
  };
}

export async function createSyncRun(input: {
  orgId: string;
  trigger: 'manual' | 'schedule' | 'retry';
  userId: string | null;
  previousSyncRunId?: string;
}) {
  const client = serviceClient();
  const schedule = await loadSchedule(input.orgId);

  const { data: profiles, error: profileError } = await client
    .schema('workos')
    .from('search_profiles')
    .select('*')
    .eq('org_id', input.orgId)
    .eq('active', true)
    .order('created_at', { ascending: true });
  if (profileError) throw new HttpError(500, 'profiles_lookup_failed', profileError.message);
  const activeProfiles = profiles ?? [];

  const { data: activeSync, error: activeSyncError } = await client
    .schema('workos')
    .from('sync_runs')
    .select('id,status')
    .eq('org_id', input.orgId)
    .in('status', ['queued', 'running'])
    .maybeSingle();
  if (activeSyncError) throw new HttpError(500, 'sync_state_failed', activeSyncError.message);
  if (activeSync) throw new HttpError(409, 'sync_already_active', `Sync is already ${activeSync.status}`);

  const profileIds = activeProfiles.map((profile) => profile.id);
  if (profileIds.length > 0) {
    const { data: activeRuns, error: activeRunsError } = await client
      .schema('workos')
      .from('scrape_runs')
      .select('id,search_profile_id,status')
      .eq('org_id', input.orgId)
      .in('search_profile_id', profileIds)
      .in('status', ['queued', 'running']);
    if (activeRunsError) throw new HttpError(500, 'active_runs_lookup_failed', activeRunsError.message);
    if (activeRuns && activeRuns.length > 0) {
      throw new HttpError(409, 'profile_run_active', 'A profile in this sync already has an active run');
    }
  }

  for (const profile of activeProfiles) {
    const parsed = searchProfileConfigSchema.safeParse(profile.config);
    if (!parsed.success) {
      throw new HttpError(409, 'invalid_profile_config', `Search profile "${profile.name}" has invalid config`);
    }
  }

  const runCount = activeProfiles.length + 1;
  await enforceUsage(input.orgId, 'runs', runCount);

  const { data: syncRun, error: syncError } = await client
    .schema('workos')
    .from('sync_runs')
    .insert({
      org_id: input.orgId,
      trigger: input.trigger,
      status: 'queued',
      started_by: input.userId,
      ...(input.previousSyncRunId ? { error: `Retry of ${input.previousSyncRunId}` } : {}),
    })
    .select('*')
    .single();
  if (syncError) throw new HttpError(500, 'sync_create_failed', syncError.message);

  try {
    const defaultConfig = {
      ...defaultEmeaProfileConfig(),
      schedule: { ...defaultEmeaProfileConfig().schedule, maxResults: schedule.max_results },
    };
    const { data: defaultRun, error: defaultRunError } = await client
      .schema('workos')
      .from('scrape_runs')
      .insert({
        org_id: input.orgId,
        search_profile_id: null,
        sync_run_id: syncRun.id,
        config_snapshot: defaultConfig as unknown as NonNullable<Json>,
        trigger: input.trigger === 'schedule' ? 'schedule' : 'manual',
        status: 'queued',
        started_by: input.userId,
        stats: emptyRunStats() as unknown as NonNullable<Json>,
      })
      .select('id')
      .single();
    if (defaultRunError) throw new HttpError(500, 'sync_run_create_failed', defaultRunError.message);

    const { error: defaultJobError } = await client.schema('workos').from('jobs').insert({
      org_id: input.orgId,
      type: 'scrape_profile',
      payload: {
        runId: defaultRun.id,
        orgId: input.orgId,
        searchProfileId: null,
        syncRunId: syncRun.id,
        defaultProfile: true,
      },
    });
    if (defaultJobError) throw new HttpError(500, 'sync_job_create_failed', defaultJobError.message);

    for (const profile of activeProfiles) {
      const parsed = searchProfileConfigSchema.safeParse(profile.config);
      if (!parsed.success) {
        throw new HttpError(409, 'invalid_profile_config', `Search profile "${profile.name}" has invalid config`);
      }
      const config = {
        ...parsed.data,
        schedule: { ...parsed.data.schedule, maxResults: schedule.max_results },
      };
      const childTrigger = input.trigger === 'schedule' ? 'schedule' : 'manual';
      const { data: run, error: runError } = await client
        .schema('workos')
        .from('scrape_runs')
        .insert({
          org_id: input.orgId,
          search_profile_id: profile.id,
          sync_run_id: syncRun.id,
          config_snapshot: config as unknown as NonNullable<Json>,
          trigger: childTrigger,
          status: 'queued',
          started_by: input.userId,
          stats: emptyRunStats() as unknown as NonNullable<Json>,
        })
        .select('id')
        .single();
      if (runError) throw new HttpError(500, 'sync_run_create_failed', runError.message);

      const { error: jobError } = await client.schema('workos').from('jobs').insert({
        org_id: input.orgId,
        type: 'scrape_profile',
        payload: {
          runId: run.id,
          orgId: input.orgId,
          searchProfileId: profile.id,
          syncRunId: syncRun.id,
        },
      });
      if (jobError) throw new HttpError(500, 'sync_job_create_failed', jobError.message);
    }
  } catch (error) {
    await client
      .schema('workos')
      .from('sync_runs')
      .update({
        status: 'failed',
        error: error instanceof Error ? error.message.slice(0, 2000) : 'Sync enqueue failed',
        finished_at: new Date().toISOString(),
      })
      .eq('id', syncRun.id);
    throw error;
  }

  await incrementUsage(input.orgId, { scrapes: runCount });

  await client.schema('workos').from('audit_log').insert({
    org_id: input.orgId,
    actor_id: input.userId,
    action: 'sync_run.queued',
    entity_type: 'sync_run',
    entity_id: syncRun.id,
    after: { trigger: input.trigger, profiles: activeProfiles.length, defaultProfile: true },
  });

  await dispatchWorker(syncRun.id);

  return syncRun;
}
