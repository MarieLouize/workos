import {
  currentPeriodStart,
  defaultEmeaProfileConfig,
  emptyRunStats,
  planLimits,
  searchProfileConfigSchema,
} from '@workos/core';
import type { Json } from '@workos/db';
import { db } from '../env.js';
import { isDue } from './schedule.js';

let running = false;

async function orgCanRun(orgId: string, amount: number): Promise<boolean> {
  const { data: org } = await db().from('organizations').select('plan').eq('id', orgId).maybeSingle();
  const limit = planLimits(org?.plan ?? 'free').runsPerMonth;
  const { data: usage } = await db()
    .schema('workos').from('usage_counters')
    .select('scrapes')
    .eq('org_id', orgId)
    .eq('period_start', currentPeriodStart())
    .maybeSingle();
  return (usage?.scrapes ?? 0) + amount <= limit;
}

async function touchSchedule(orgId: string): Promise<void> {
  await db()
    .schema('workos').from('sync_schedule')
    .update({ last_enqueued_at: new Date().toISOString() })
    .eq('org_id', orgId);
}

/**
 * Enqueue one unified sync run across all active search profiles for each due
 * org schedule. Safe to call on a timer.
 */
export async function schedulerTick(now = new Date()): Promise<void> {
  if (running) return;
  running = true;
  try {
    const { data: schedules, error } = await db()
      .schema('workos').from('sync_schedule')
      .select('*')
      .eq('enabled', true)
      .limit(200);

    if (error) {
      console.error(`[scheduler] could not load sync schedules: ${error.message}`);
      return;
    }

    for (const schedule of schedules ?? []) {
      const from = new Date(schedule.last_enqueued_at ?? schedule.created_at);
      if (!isDue(schedule.cron, schedule.timezone, from, now)) continue;

      const { data: activeSync } = await db()
        .schema('workos').from('sync_runs')
        .select('id,status')
        .eq('org_id', schedule.org_id)
        .in('status', ['queued', 'running'])
        .maybeSingle();
      if (activeSync) {
        console.log(`[scheduler] skipping ${schedule.org_id}: sync already ${activeSync.status}`);
        continue;
      }

      const { data: profiles, error: profileError } = await db()
        .schema('workos').from('search_profiles')
        .select('*')
        .eq('org_id', schedule.org_id)
        .eq('active', true)
        .order('created_at', { ascending: true });

      if (profileError) {
        console.error(`[scheduler] could not load profiles for ${schedule.org_id}: ${profileError.message}`);
        await touchSchedule(schedule.org_id);
        continue;
      }

      const activeProfiles = profiles ?? [];
      const runCount = activeProfiles.length + 1;

      if (!(await orgCanRun(schedule.org_id, runCount))) {
        console.log(`[scheduler] skipping ${schedule.org_id}: monthly run limit reached`);
        await touchSchedule(schedule.org_id);
        continue;
      }

      const profileIds = activeProfiles.map((profile) => profile.id);
      if (profileIds.length > 0) {
        const { data: activeRuns } = await db()
          .schema('workos').from('scrape_runs')
          .select('id')
          .eq('org_id', schedule.org_id)
          .in('search_profile_id', profileIds)
          .in('status', ['queued', 'running']);

        if (activeRuns && activeRuns.length > 0) {
          console.log(`[scheduler] skipping ${schedule.org_id}: a profile already has an active run`);
          await touchSchedule(schedule.org_id);
          continue;
        }
      }

      const { data: syncRun, error: syncError } = await db()
        .schema('workos').from('sync_runs')
        .insert({
          org_id: schedule.org_id,
          trigger: 'schedule',
          status: 'queued',
        })
        .select('id')
        .single();

      if (syncError) {
        console.error(`[scheduler] sync create failed for ${schedule.org_id}: ${syncError.message}`);
        continue;
      }

      let failed = false;
      const defaultConfig = {
        ...defaultEmeaProfileConfig(),
        schedule: { ...defaultEmeaProfileConfig().schedule, maxResults: schedule.max_results },
      };
      const { data: defaultRun, error: defaultRunError } = await db()
        .schema('workos').from('scrape_runs')
        .insert({
          org_id: schedule.org_id,
          search_profile_id: null,
          sync_run_id: syncRun.id,
          config_snapshot: defaultConfig as unknown as NonNullable<Json>,
          trigger: 'schedule',
          status: 'queued',
          stats: emptyRunStats() as unknown as NonNullable<Json>,
        })
        .select('id')
        .single();

      if (defaultRunError || !defaultRun) {
        console.error(`[scheduler] default run create failed for ${schedule.org_id}: ${defaultRunError?.message ?? 'no row'}`);
        failed = true;
      } else {
        const { error: defaultJobError } = await db().schema('workos').from('jobs').insert({
          org_id: schedule.org_id,
          type: 'scrape_profile',
          payload: {
            runId: defaultRun.id,
            orgId: schedule.org_id,
            searchProfileId: null,
            syncRunId: syncRun.id,
            defaultProfile: true,
          },
        });
        if (defaultJobError) {
          console.error(`[scheduler] default job create failed for ${schedule.org_id}: ${defaultJobError.message}`);
          failed = true;
        }
      }

      for (const profile of activeProfiles) {
        if (failed) break;
        const parsed = searchProfileConfigSchema.safeParse(profile.config);
        if (!parsed.success) {
          console.error(`[scheduler] invalid profile config ${profile.id}; failing sync ${syncRun.id}`);
          failed = true;
          break;
        }

        const config = {
          ...parsed.data,
          schedule: { ...parsed.data.schedule, maxResults: schedule.max_results },
        };

        const { data: run, error: runError } = await db()
          .schema('workos').from('scrape_runs')
          .insert({
            org_id: schedule.org_id,
            search_profile_id: profile.id,
            sync_run_id: syncRun.id,
            config_snapshot: config as unknown as NonNullable<Json>,
            trigger: 'schedule',
            status: 'queued',
            stats: emptyRunStats() as unknown as NonNullable<Json>,
          })
          .select('id')
          .single();

        if (runError) {
          console.error(`[scheduler] run create failed for ${profile.id}: ${runError.message}`);
          failed = true;
          break;
        }

        const { error: jobError } = await db().schema('workos').from('jobs').insert({
          org_id: schedule.org_id,
          type: 'scrape_profile',
          payload: {
            runId: run.id,
            orgId: schedule.org_id,
            searchProfileId: profile.id,
            syncRunId: syncRun.id,
          },
        });

        if (jobError) {
          console.error(`[scheduler] job create failed for ${profile.id}: ${jobError.message}`);
          failed = true;
          break;
        }
      }

      if (failed) {
        await db()
          .schema('workos').from('sync_runs')
          .update({
            status: 'failed',
            error: 'Could not enqueue one or more profile runs',
            finished_at: new Date().toISOString(),
          })
          .eq('id', syncRun.id);
        await touchSchedule(schedule.org_id);
        continue;
      }

      await db().rpc('increment_usage', {
        p_org: schedule.org_id,
        p_scrapes: runCount,
        p_generations: 0,
        p_tokens: 0,
      });

      await touchSchedule(schedule.org_id);

      await db().schema('workos').from('audit_log').insert({
        org_id: schedule.org_id,
        actor_id: null,
        action: 'sync_run.queued',
        entity_type: 'sync_run',
        entity_id: syncRun.id,
        after: { trigger: 'schedule', profiles: activeProfiles.length, defaultProfile: true },
      });

      console.log(`[scheduler] queued sync ${syncRun.id} for ${runCount} profile(s)`);
    }
  } finally {
    running = false;
  }
}
