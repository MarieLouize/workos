import { Router } from 'express';
import { z } from 'zod';
import { dryRunPreview, searchProfileConfigSchema } from '@workos/core';
import { asyncHandler } from '../errors.js';
import { requireAuth, requireOrg } from '../middleware/auth.js';
import { loadSearchProfileConfig } from '../services/search-profiles.js';

export const previewRouter = Router();

const paramsSchema = z.object({
  orgId: z.string().uuid(),
  profileId: z.string().uuid(),
});

const bodySchema = z.object({
  config: searchProfileConfigSchema.optional(),
  limit: z.number().int().min(1).max(24).default(8),
});

/**
 * Phase 1 dry run. Evaluates the draft or stored config against bundled fixtures.
 * No rows are written and no source is contacted.
 */
previewRouter.post(
  '/orgs/:orgId/search-profiles/:profileId/dry-run',
  requireAuth,
  requireOrg,
  asyncHandler(async (req, res) => {
    const params = paramsSchema.parse(req.params);
    const body = bodySchema.parse(req.body ?? {});

    const config = body.config ?? (await loadSearchProfileConfig(params.orgId, params.profileId));
    const summary = dryRunPreview({ config, limit: body.limit });

    res.json({
      source: body.config ? 'draft' : 'stored',
      generatedAt: new Date().toISOString(),
      summary,
    });
  }),
);
