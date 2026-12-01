import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../errors.js';
import { requireAuth, requireOrg, requireRole } from '../middleware/auth.js';
import { createSyncRun, getSyncState, updateSyncSchedule } from '../services/sync.js';

export const syncRouter = Router();

const schedulePatchSchema = z.object({
  enabled: z.boolean().optional(),
  cron: z.string().trim().min(1).max(80).optional(),
  timezone: z.string().trim().min(1).max(80).optional(),
  maxResults: z.number().int().min(1).max(1000).optional(),
});

syncRouter.get(
  '/orgs/:orgId/sync',
  requireAuth,
  requireOrg,
  asyncHandler(async (req, res) => {
    res.json(await getSyncState(req.org!.id));
  }),
);

syncRouter.post(
  '/orgs/:orgId/sync/run',
  requireAuth,
  requireOrg,
  requireRole('owner', 'admin', 'member'),
  asyncHandler(async (req, res) => {
    const run = await createSyncRun({
      orgId: req.org!.id,
      trigger: 'manual',
      userId: req.user!.id,
    });
    res.status(201).json({ run });
  }),
);

syncRouter.patch(
  '/orgs/:orgId/sync/schedule',
  requireAuth,
  requireOrg,
  requireRole('owner', 'admin'),
  asyncHandler(async (req, res) => {
    const patch = schedulePatchSchema.parse(req.body);
    res.json({ schedule: await updateSyncSchedule(req.org!.id, patch) });
  }),
);
