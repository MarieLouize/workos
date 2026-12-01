import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../errors.js';
import { requireAuth, requireOrg } from '../middleware/auth.js';
import { serviceClient } from '../supabase.js';

export const insightsRouter = Router();

const paramsSchema = z.object({ orgId: z.string().uuid() });

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function increment(map: Record<string, number>, key: string) {
  map[key] = (map[key] ?? 0) + 1;
}

insightsRouter.get(
  '/orgs/:orgId/insights',
  requireAuth,
  requireOrg,
  asyncHandler(async (req, res) => {
    const params = paramsSchema.parse(req.params);
    const orgId = params.orgId;

    const [runsRes, opportunitiesRes, artifactsRes, claimsRes, llmRes, contentRes, metricsRes] =
      await Promise.all([
        serviceClient().schema('workos').from('scrape_runs').select('status,created_at,stats').eq('org_id', orgId).limit(2000),
        serviceClient()
          .schema('workos').from('opportunities')
          .select('id,status,direction,fit_score')
          .eq('org_id', orgId)
          .limit(5000),
        serviceClient()
          .schema('workos').from('artifacts')
          .select('id,status,opportunity_id')
          .eq('org_id', orgId)
          .limit(5000),
        serviceClient().schema('workos').from('artifact_claims').select('support').eq('org_id', orgId).limit(10000),
        serviceClient()
          .schema('workos').from('llm_runs')
          .select('tokens:input_tokens,output_tokens,cost_usd,status,provider,task')
          .eq('org_id', orgId)
          .limit(5000),
        serviceClient()
          .schema('workos').from('content_pieces')
          .select('id,status,platform,expected_outcome')
          .eq('org_id', orgId)
          .limit(5000),
        serviceClient()
          .schema('workos').from('post_metrics')
          .select('content_piece_id,metric,value,captured_at')
          .eq('org_id', orgId)
          .order('captured_at', { ascending: false })
          .limit(10000),
      ]);

    const queryError =
      runsRes.error ??
      opportunitiesRes.error ??
      artifactsRes.error ??
      claimsRes.error ??
      llmRes.error ??
      contentRes.error ??
      metricsRes.error;
    if (queryError) throw new Error(queryError.message);

    const runs = runsRes.data ?? [];
    const opportunities = opportunitiesRes.data ?? [];
    const artifacts = artifactsRes.data ?? [];
    const claims = claimsRes.data ?? [];
    const llmRuns = llmRes.data ?? [];
    const content = contentRes.data ?? [];
    const metrics = metricsRes.data ?? [];

    const runsByStatus: Record<string, number> = {};
    const sources = new Map<
      string,
      { fetched: number; inserted: number; failed: number; succeeded: number }
    >();
    for (const run of runs) {
      increment(runsByStatus, run.status);
      const sourceStats = record(record(run.stats).sources);
      for (const [name, raw] of Object.entries(sourceStats)) {
        const entry = record(raw);
        const current = sources.get(name) ?? { fetched: 0, inserted: 0, failed: 0, succeeded: 0 };
        current.fetched += Number(entry.fetched ?? 0);
        current.inserted += Number(entry.inserted ?? 0);
        if (entry.status === 'failed') current.failed += 1;
        if (entry.status === 'succeeded') current.succeeded += 1;
        sources.set(name, current);
      }
    }

    const opportunitiesByStatus: Record<string, number> = {};
    const opportunitiesByDirection: Record<string, number> = {};
    let fitSum = 0;
    let fitCount = 0;
    for (const row of opportunities) {
      increment(opportunitiesByStatus, row.status);
      if (row.direction) increment(opportunitiesByDirection, row.direction);
      if (typeof row.fit_score === 'number') {
        fitSum += row.fit_score;
        fitCount += 1;
      }
    }

    const artifactsByStatus: Record<string, number> = {};
    const artifactOpportunities = new Set<string>();
    for (const row of artifacts) {
      increment(artifactsByStatus, row.status);
      if (row.opportunity_id) artifactOpportunities.add(row.opportunity_id);
    }
    const applied = opportunities.filter((row) => row.status === 'applied');
    const appliedWithArtifact = applied.filter((row) => artifactOpportunities.has(row.id)).length;

    const supported = claims.filter((claim) => claim.support === 'supported').length;
    const weak = claims.filter((claim) => claim.support === 'weak').length;
    const unsupported = claims.filter((claim) => claim.support === 'unsupported').length;
    const claimTotal = claims.length;

    let tokens = 0;
    let costUsd = 0;
    let fallbacks = 0;
    let succeeded = 0;
    const llmByProvider: Record<string, { runs: number; tokens: number; costUsd: number }> = {};
    for (const run of llmRuns) {
      const runTokens = Number(run.tokens ?? 0) + Number(run.output_tokens ?? 0);
      const cost = Number(run.cost_usd ?? 0);
      tokens += runTokens;
      costUsd += cost;
      if (run.status === 'fallback') fallbacks += 1;
      if (run.status === 'succeeded') succeeded += 1;
      const provider = run.provider ?? 'unknown';
      const current = llmByProvider[provider] ?? { runs: 0, tokens: 0, costUsd: 0 };
      current.runs += 1;
      current.tokens += runTokens;
      current.costUsd += cost;
      llmByProvider[provider] = current;
    }

    const latestMetrics = new Map<string, Record<string, number>>();
    for (const row of metrics) {
      const current = latestMetrics.get(row.content_piece_id) ?? {};
      if (current[row.metric] === undefined) current[row.metric] = Number(row.value);
      latestMetrics.set(row.content_piece_id, current);
    }

    const contentByStatus: Record<string, number> = {};
    const contentByPlatform: Record<string, number> = {};
    const engagement: Record<string, number> = {};
    let measuredWithTarget = 0;
    let targetMet = 0;

    for (const piece of content) {
      increment(contentByStatus, piece.status);
      increment(contentByPlatform, piece.platform);
      const actual = latestMetrics.get(piece.id) ?? {};
      for (const [metric, value] of Object.entries(actual)) {
        engagement[metric] = (engagement[metric] ?? 0) + value;
      }

      const expected = record(piece.expected_outcome);
      const metric = typeof expected.metric === 'string' ? expected.metric : null;
      const target = typeof expected.target === 'number' ? expected.target : null;
      if (metric && target !== null && actual[metric] !== undefined) {
        measuredWithTarget += 1;
        if ((actual[metric] ?? 0) >= target) targetMet += 1;
      }
    }

    res.json({
      generatedAt: new Date().toISOString(),
      runs: {
        total: runs.length,
        byStatus: runsByStatus,
        completed: runsByStatus.completed ?? 0,
        failed: runsByStatus.failed ?? 0,
        successRate:
          (runsByStatus.completed ?? 0) + (runsByStatus.failed ?? 0) === 0
            ? 0
            : Math.round(
                ((runsByStatus.completed ?? 0) /
                  ((runsByStatus.completed ?? 0) + (runsByStatus.failed ?? 0))) *
                  100,
              ),
        sources: [...sources.entries()].map(([name, value]) => ({ name, ...value })),
      },
      opportunities: {
        total: opportunities.length,
        byStatus: opportunitiesByStatus,
        byDirection: opportunitiesByDirection,
        averageFit: fitCount === 0 ? 0 : Math.round(fitSum / fitCount),
        applied: applied.length,
        appliedWithArtifact,
        artifactCoverage:
          applied.length === 0 ? 0 : Math.round((appliedWithArtifact / applied.length) * 100),
      },
      artifacts: {
        total: artifacts.length,
        byStatus: artifactsByStatus,
        grounding: {
          supported,
          weak,
          unsupported,
          total: claimTotal,
          passRate: claimTotal === 0 ? 0 : Math.round((supported / claimTotal) * 100),
        },
      },
      llm: {
        runs: llmRuns.length,
        tokens,
        costUsd: Number(costUsd.toFixed(4)),
        fallbacks,
        succeeded,
        fallbackRate:
          llmRuns.length === 0 ? 0 : Math.round((fallbacks / llmRuns.length) * 100),
        byProvider: llmByProvider,
      },
      content: {
        total: content.length,
        byStatus: contentByStatus,
        byPlatform: contentByPlatform,
        calibration: {
          measured: measuredWithTarget,
          targetMet,
          metRate: measuredWithTarget === 0 ? 0 : Math.round((targetMet / measuredWithTarget) * 100),
        },
        engagement,
      },
    });
  }),
);
