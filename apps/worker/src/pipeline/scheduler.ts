import {
  currentPeriodStart,
  emptyRunStats,
  planLimits,
  searchProfileConfigSchema,
} from '@workos/core';
import type { Json } from '@workos/db';
import { db } from '../env.js';
import { isDue } from './schedule.js';

let running = false;

async function orgCanRun(orgId: string): Promise<boolean> {
  const { data: org } = await db().from('organizations').select('plan').eq('id', orgId).maybeSingle();
  const limit = planLimits(org?.plan ?? 'free').runsPerMonth;
  const { data: usage } = await db()
    .from('usage_counters')
    .select('scrapes')
    .eq('org_id', orgId)
    .eq('period_start', currentPeriodStart())
    .maybeSingle();
  return (usage?.scrapes ?? 0) < limit;
}

/**
 * Enqueue due scheduled runs. Safe to call on a timer: the unique active-run
 * index, last_run_at update, and `running` guard prevent duplicate enqueues.
 */
export async function schedulerTick(now = new Date()): Promise<void> {
  if (running) return;
  running = true;
  try {
    const { data: profiles, error } = await db()
      .from('search_profiles')
      .select('*')
      .eq('active', true)
      .limit(200);

    if (error) {
      console.error(`[scheduler] could not load profiles: ${error.message}`);
      return;
    }

    for (const profile of profiles ?? []) {
      const parsed = searchProfileConfigSchema.safeParse(profile.config);
      if (!parsed.success) continue;

      const from = new Date(profile.last_run_at ?? profile.created_at);
      if (!isDue(parsed.data.schedule.cron, parsed.data.schedule.timezone, from, now)) continue;

      const { data: active } = await db()
        .from('scrape_runs')
        .select('id')
        .eq('search_profile_id', profile.id)
        .in('status', ['queued', 'running'])
        .maybeSingle();
      if (active) continue;

      if (!(await orgCanRun(profile.org_id))) {
        console.log(`[scheduler] skipping ${profile.id}: monthly run limit reached`);
        continue;
      }

      const { data: run, error: runError } = await db()
        .from('scrape_runs')
        .insert({
          org_id: profile.org_id,
          search_profile_id: profile.id,
          config_snapshot: parsed.data as unknown as Json,
          trigger: 'schedule',
          status: 'queued',
          stats: emptyRunStats() as unknown as Json,
        })
        .select('id')
        .single();

      if (runError) {
        if (runError.code !== '23505') {
          console.error(`[scheduler] run create failed for ${profile.id}: ${runError.message}`);
        }
        continue;
      }

      const { error: jobError } = await db().from('jobs').insert({
        org_id: profile.org_id,
        type: 'scrape_profile',
        payload: {
          runId: run.id,
          orgId: profile.org_id,
          searchProfileId: profile.id,
          trigger: 'schedule',
        },
      });

      if (jobError) {
        await db()
          .from('scrape_runs')
          .update({ status: 'failed', error: `Could not enqueue scheduled run: ${jobError.message}` })
          .eq('id', run.id);
        continue;
      }

      await db()
        .from('search_profiles')
        .update({ last_run_at: new Date().toISOString() })
        .eq('id', profile.id);

      await db().rpc('increment_usage', {
        p_org: profile.org_id,
        p_scrapes: 1,
        p_generations: 0,
        p_tokens: 0,
      });

      await db().from('audit_log').insert({
        org_id: profile.org_id,
        actor_id: null,
        action: 'scrape_run.queued',
        entity_type: 'scrape_run',
        entity_id: run.id,
        after: { trigger: 'schedule', search_profile_id: profile.id },
      });

      console.log(`[scheduler] queued ${profile.id} → run ${run.id}`);
    }
  } finally {
    running = false;
  }
}
