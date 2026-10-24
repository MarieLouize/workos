import { Router } from 'express';
import { z } from 'zod';
import { CONTENT_METRICS } from '@workos/core';
import { asyncHandler } from '../errors.js';
import { requireAuth, requireOrg, requireRole } from '../middleware/auth.js';
import {
  approveContent,
  captureContentMetrics,
  generateContent,
  markContentPosted,
  updateContent,
} from '../services/content.js';

export const contentRouter = Router();

const paramsSchema = z.object({
  orgId: z.string().uuid(),
  contentId: z.string().uuid().optional(),
});

const platformSchema = z.enum(['linkedin', 'x', 'instagram', 'threads', 'blog', 'other']);
const formatSchema = z.enum(['single', 'thread', 'card', 'reply', 'article']);

contentRouter.post(
  '/orgs/:orgId/content/draft',
  requireAuth,
  requireOrg,
  requireRole('owner', 'admin', 'member'),
  asyncHandler(async (req, res) => {
    const params = paramsSchema.parse(req.params);
    const body = z
      .object({
        topic: z.string().trim().min(3).max(300),
        platform: platformSchema,
        format: formatSchema,
        signalId: z.string().uuid().optional(),
        careerProfileId: z.string().uuid().optional(),
      })
      .parse(req.body);

    const piece = await generateContent({
      orgId: req.org!.id,
      userId: req.user!.id,
      topic: body.topic,
      platform: body.platform,
      format: body.format,
      signalId: body.signalId,
      careerProfileId: body.careerProfileId,
    });
    res.status(201).json({ content: piece });
  }),
);

contentRouter.patch(
  '/orgs/:orgId/content/:contentId',
  requireAuth,
  requireOrg,
  requireRole('owner', 'admin', 'member'),
  asyncHandler(async (req, res) => {
    const params = paramsSchema.parse(req.params);
    const body = z
      .object({
        body: z.string().trim().min(20).max(8000).optional(),
        scheduledFor: z.string().trim().min(1).nullable().optional(),
      })
      .parse(req.body);

    const piece = await updateContent({
      orgId: req.org!.id,
      contentId: params.contentId!,
      userId: req.user!.id,
      body: body.body,
      scheduledFor: body.scheduledFor,
    });
    res.json({ content: piece });
  }),
);

contentRouter.post(
  '/orgs/:orgId/content/:contentId/approve',
  requireAuth,
  requireOrg,
  requireRole('owner', 'admin', 'member'),
  asyncHandler(async (req, res) => {
    const params = paramsSchema.parse(req.params);
    const piece = await approveContent({
      orgId: req.org!.id,
      contentId: params.contentId!,
      userId: req.user!.id,
    });
    res.json({ content: piece });
  }),
);

contentRouter.post(
  '/orgs/:orgId/content/:contentId/posted',
  requireAuth,
  requireOrg,
  requireRole('owner', 'admin', 'member'),
  asyncHandler(async (req, res) => {
    const params = paramsSchema.parse(req.params);
    const body = z.object({ url: z.string().url().max(2000) }).parse(req.body);
    const piece = await markContentPosted({
      orgId: req.org!.id,
      contentId: params.contentId!,
      userId: req.user!.id,
      url: body.url,
    });
    res.json({ content: piece });
  }),
);

contentRouter.post(
  '/orgs/:orgId/content/:contentId/metrics',
  requireAuth,
  requireOrg,
  requireRole('owner', 'admin', 'member'),
  asyncHandler(async (req, res) => {
    const params = paramsSchema.parse(req.params);
    const body = z
      .object({
        metrics: z.record(z.enum(CONTENT_METRICS), z.number().min(0).max(1_000_000_000)),
      })
      .parse(req.body);
    const piece = await captureContentMetrics({
      orgId: req.org!.id,
      contentId: params.contentId!,
      userId: req.user!.id,
      metrics: body.metrics,
    });
    res.json({ content: piece });
  }),
);
