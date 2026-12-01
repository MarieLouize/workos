import { Router } from 'express';
import { z } from 'zod';
import type { Json, ScrapeRunRow } from '@workos/db';
import type { RunDiff, RunDiffItem } from '@workos/core';
import { HttpError, asyncHandler } from '../errors.js';
import { requireAuth, requireOrg, requireRole } from '../middleware/auth.js';
import { loadSearchProfile } from '../services/search-profiles.js';
import { serviceClient } from '../supabase.js';
import { enforceUsage, incrementUsage } from '../services/usage.js';

export const runsRouter = Router();

const idsSchema = z.object({
  orgId: z.string().uuid(),
  profileId: z.string().uuid().optional(),
  runId: z.string().uuid().optional(),
});

async function getRun(orgId: string, runId: string): Promise<ScrapeRunRow> {
  const { data, error } = await serviceClient()
    .schema('workos').from('scrape_runs')
    .select('*')
    .eq('id', runId)
    .eq('org_id', orgId)
    .maybeSingle();
  if (error) throw new HttpError(500, 'run_lookup_failed', error.message);
  if (!data) throw new HttpError(404, 'run_not_found', 'Scrape run not found');
  return data;
}

async function enqueueRun(input: {
  orgId: string;
  searchProfileId: string;
  configSnapshot: Json;
  trigger: 'manual' | 'schedule' | 'retry';
  userId: string;
  previousRunId?: string;
}): Promise<ScrapeRunRow> {
  await enforceUsage(input.orgId, 'runs');

  const { data: active, error: activeError } = await serviceClient()
    .schema('workos').from('scrape_runs')
    .select('id,status')
    .eq('org_id', input.orgId)
    .eq('search_profile_id', input.searchProfileId)
    .in('status', ['queued', 'running'])
    .maybeSingle();

  if (activeError) throw new HttpError(500, 'run_lookup_failed', activeError.message);
  if (active) {
    throw new HttpError(409, 'run_already_active', `A run is already ${active.status} for this profile`);
  }

  const { data: run, error: runError } = await serviceClient()
    .schema('workos').from('scrape_runs')
    .insert({
      org_id: input.orgId,
      search_profile_id: input.searchProfileId,
      config_snapshot: input.configSnapshot as NonNullable<Json>,
      trigger: input.trigger,
      status: 'queued',
      started_by: input.userId,
      stats: ({
        fetched: 0,
        normalized: 0,
        inserted: 0,
        updated: 0,
        skipped: 0,
        byDirection: {},
        sources: {},
      }) as NonNullable<Json>,
    })
    .select('*')
    .single();

  if (runError) {
    if (runError.code === '23505') {
      throw new HttpError(409, 'run_already_active', 'A run is already active for this profile');
    }
    throw new HttpError(500, 'run_create_failed', runError.message);
  }

  const { error: jobError } = await serviceClient().schema('workos').from('jobs').insert({
    org_id: input.orgId,
    type: 'scrape_profile',
    payload: {
      runId: run.id,
      orgId: input.orgId,
      searchProfileId: input.searchProfileId,
      ...(input.previousRunId ? { retryOf: input.previousRunId } : {}),
    },
  });

  if (jobError) {
    await serviceClient()
      .schema('workos').from('scrape_runs')
      .update({ status: 'failed', error: `Could not enqueue run: ${jobError.message}` })
      .eq('id', run.id);
    throw new HttpError(500, 'run_enqueue_failed', jobError.message);
  }

  await incrementUsage(input.orgId, { scrapes: 1 });

  await serviceClient().schema('workos').from('audit_log').insert({
    org_id: input.orgId,
    actor_id: input.userId,
    action: 'scrape_run.queued',
    entity_type: 'scrape_run',
    entity_id: run.id,
    after: { search_profile_id: input.searchProfileId, trigger: input.trigger },
  });

  return run;
}

runsRouter.post(
  '/orgs/:orgId/search-profiles/:profileId/run',
  requireAuth,
  requireOrg,
  requireRole('owner', 'admin', 'member'),
  asyncHandler(async (req, res) => {
    const params = idsSchema.parse(req.params);
    const orgId = req.org!.id;
    const profile = await loadSearchProfile(orgId, params.profileId!);

    if (!profile.active) {
      throw new HttpError(409, 'profile_paused', 'Activate this search profile before running it');
    }

    const run = await enqueueRun({
      orgId,
      searchProfileId: profile.id,
      configSnapshot: profile.config as unknown as Json,
      trigger: 'manual',
      userId: req.user!.id,
    });

    res.status(201).json({ run });
  }),
);

runsRouter.post(
  '/orgs/:orgId/runs/:runId/cancel',
  requireAuth,
  requireOrg,
  requireRole('owner', 'admin', 'member'),
  asyncHandler(async (req, res) => {
    const params = idsSchema.parse(req.params);
    const orgId = req.org!.id;
    const run = await getRun(orgId, params.runId!);

    if (run.status !== 'queued' && run.status !== 'running') {
      throw new HttpError(409, 'run_not_cancellable', `Run is already ${run.status}`);
    }

    const { error } = await serviceClient()
      .schema('workos').from('scrape_runs')
      .update({ status: 'cancelled', finished_at: new Date().toISOString() })
      .eq('id', run.id);
    if (error) throw new HttpError(500, 'run_cancel_failed', error.message);

    await serviceClient()
      .schema('workos').from('jobs')
      .update({ status: 'cancelled' })
      .eq('type', 'scrape_profile')
      .eq('status', 'queued')
      .filter('payload->>runId', 'eq', run.id);

    await serviceClient().schema('workos').from('audit_log').insert({
      org_id: orgId,
      actor_id: req.user!.id,
      action: 'scrape_run.cancelled',
      entity_type: 'scrape_run',
      entity_id: run.id,
    });

    res.json({ run: { ...run, status: 'cancelled' } });
  }),
);

runsRouter.post(
  '/orgs/:orgId/runs/:runId/retry',
  requireAuth,
  requireOrg,
  requireRole('owner', 'admin', 'member'),
  asyncHandler(async (req, res) => {
    const params = idsSchema.parse(req.params);
    const orgId = req.org!.id;
    const run = await getRun(orgId, params.runId!);

    if (run.status === 'queued' || run.status === 'running') {
      throw new HttpError(409, 'run_already_active', 'This run is still active');
    }
    if (!run.search_profile_id) {
      throw new HttpError(409, 'run_has_no_profile', 'This run has no search profile to retry');
    }

    const next = await enqueueRun({
      orgId,
      searchProfileId: run.search_profile_id,
      configSnapshot: run.config_snapshot,
      trigger: 'retry',
      userId: req.user!.id,
      previousRunId: run.id,
    });

    res.status(201).json({ run: next });
  }),
);

runsRouter.get(
  '/orgs/:orgId/runs/:runId/diff',
  requireAuth,
  requireOrg,
  asyncHandler(async (req, res) => {
    const params = idsSchema.parse(req.params);
    const orgId = req.org!.id;
    const run = await getRun(orgId, params.runId!);

    if (!run.search_profile_id) {
      const empty: RunDiff = {
        hasPrevious: false,
        previousRunId: null,
        added: [],
        removed: [],
        changed: [],
        unchanged: 0,
        addedCount: 0,
        removedCount: 0,
        changedCount: 0,
      };
      res.json(empty);
      return;
    }

    const { data: previous, error: previousError } = await serviceClient()
      .schema('workos').from('scrape_runs')
      .select('id,created_at')
      .eq('org_id', orgId)
      .eq('search_profile_id', run.search_profile_id)
      .eq('status', 'completed')
      .lt('created_at', run.created_at)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (previousError) throw new HttpError(500, 'run_lookup_failed', previousError.message);

    if (!previous) {
      const empty: RunDiff = {
        hasPrevious: false,
        previousRunId: null,
        added: [],
        removed: [],
        changed: [],
        unchanged: 0,
        addedCount: 0,
        removedCount: 0,
        changedCount: 0,
      };
      res.json(empty);
      return;
    }

    const [{ data: currentItems, error: currentError }, { data: previousItems, error: previousItemsError }] =
      await Promise.all([
        serviceClient()
          .schema('workos').from('scrape_run_items')
          .select('opportunity_id,fit_score,direction')
          .eq('run_id', run.id),
        serviceClient()
          .schema('workos').from('scrape_run_items')
          .select('opportunity_id,fit_score,direction')
          .eq('run_id', previous.id),
      ]);

    if (currentError || previousItemsError) {
      throw new HttpError(
        500,
        'run_items_failed',
        currentError?.message ?? previousItemsError?.message ?? 'Could not load run items',
      );
    }

    const currentMap = new Map(
      (currentItems ?? []).map((item) => [item.opportunity_id, item]),
    );
    const previousMap = new Map(
      (previousItems ?? []).map((item) => [item.opportunity_id, item]),
    );

    const ids = [...new Set([...currentMap.keys(), ...previousMap.keys()])];
    const { data: opportunities, error: opportunityError } = ids.length
      ? await serviceClient()
          .schema('workos').from('opportunities')
          .select('id,title,company')
          .eq('org_id', orgId)
          .in('id', ids)
      : { data: [], error: null };

    if (opportunityError) {
      throw new HttpError(500, 'opportunity_lookup_failed', opportunityError.message);
    }

    const titles = new Map((opportunities ?? []).map((row) => [row.id, row]));

    const buildItem = (
      id: string,
      score: number | null,
      direction: string | null,
      previousScore?: number | null,
      previousDirection?: string | null,
    ): RunDiffItem => {
      const row = titles.get(id);
      return {
        opportunityId: id,
        title: row?.title ?? 'Unknown role',
        company: row?.company ?? 'Unknown company',
        score,
        direction,
        previousScore,
        previousDirection,
      };
    };

    const added: RunDiffItem[] = [];
    const removed: RunDiffItem[] = [];
    const changed: RunDiffItem[] = [];
    let unchanged = 0;

    for (const [id, current] of currentMap) {
      const previousItem = previousMap.get(id);
      if (!previousItem) {
        added.push(buildItem(id, current.fit_score, current.direction));
        continue;
      }
      const scoreChanged = (current.fit_score ?? 0) !== (previousItem.fit_score ?? 0);
      const directionChanged = current.direction !== previousItem.direction;
      if (scoreChanged || directionChanged) {
        changed.push(
          buildItem(id, current.fit_score, current.direction, previousItem.fit_score, previousItem.direction),
        );
      } else {
        unchanged += 1;
      }
    }

    for (const [id, previousItem] of previousMap) {
      if (!currentMap.has(id)) {
        removed.push(buildItem(id, previousItem.fit_score, previousItem.direction));
      }
    }

    const diff: RunDiff = {
      hasPrevious: true,
      previousRunId: previous.id,
      added: added.slice(0, 200),
      removed: removed.slice(0, 200),
      changed: changed.slice(0, 200),
      unchanged,
      addedCount: added.length,
      removedCount: removed.length,
      changedCount: changed.length,
    };

    res.json(diff);
  }),
);
