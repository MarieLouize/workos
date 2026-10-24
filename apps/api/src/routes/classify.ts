import { Router } from 'express';
import { z } from 'zod';
import { classifyJob, scoreJob, searchProfileConfigSchema } from '@workos/core';
import { asyncHandler } from '../errors.js';
import { requireAuth, requireOrg } from '../middleware/auth.js';
import { loadSearchProfileConfig } from '../services/search-profiles.js';

export const classifyRouter = Router();

const classifyBodySchema = z
  .object({
    searchProfileId: z.string().uuid().optional(),
    config: searchProfileConfigSchema.optional(),
    title: z.string().trim().min(1).max(300),
    body: z.string().max(30_000).optional(),
    location: z.string().max(500).optional(),
    tags: z.array(z.string().max(80)).max(50).optional(),
    profile: z
      .object({
        skills: z.array(z.string().max(80)).max(200).optional(),
        targetTitles: z.array(z.string().max(120)).max(50).optional(),
      })
      .optional(),
  })
  .refine((value) => value.config || value.searchProfileId, {
    message: 'Provide config or searchProfileId',
    path: ['config'],
  });

classifyRouter.post(
  '/orgs/:orgId/classify',
  requireAuth,
  requireOrg,
  asyncHandler(async (req, res) => {
    const body = classifyBodySchema.parse(req.body);
    const orgId = req.org!.id;

    const config = body.searchProfileId
      ? await loadSearchProfileConfig(orgId, body.searchProfileId)
      : body.config!;

    const classification = classifyJob({
      config,
      title: body.title,
      body: body.body,
      location: body.location,
      tags: body.tags,
    });

    const score = scoreJob({
      config,
      job: {
        title: body.title,
        body: body.body,
        location: body.location,
        tags: body.tags,
      },
      profile: body.profile,
    });

    res.json({ classification, score });
  }),
);
