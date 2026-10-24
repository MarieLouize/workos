import { Router } from 'express';
import { z } from 'zod';
import { ARTIFACT_KINDS, artifactContentSchema } from '@workos/core';
import { asyncHandler } from '../errors.js';
import { requireAuth, requireOrg, requireRole } from '../middleware/auth.js';
import {
  approveArtifact,
  diffArtifact,
  exportArtifactPdf,
  generateArtifact,
  regenerateArtifact,
  updateArtifactContent,
} from '../services/artifacts.js';

export const artifactsRouter = Router();

const paramsSchema = z.object({
  orgId: z.string().uuid(),
  opportunityId: z.string().uuid().optional(),
  artifactId: z.string().uuid().optional(),
});

const generateSchema = z
  .object({
    kind: z.enum(ARTIFACT_KINDS),
    question: z.string().trim().max(1000).optional(),
    baseArtifactId: z.string().uuid().optional(),
  })
  .superRefine((value, ctx) => {
    if (value.kind === 'form_answer' && !value.question) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['question'],
        message: 'A screening question is required for form answers',
      });
    }
  });

artifactsRouter.post(
  '/orgs/:orgId/opportunities/:opportunityId/artifacts',
  requireAuth,
  requireOrg,
  requireRole('owner', 'admin', 'member'),
  asyncHandler(async (req, res) => {
    const params = paramsSchema.parse(req.params);
    const body = generateSchema.parse(req.body);
    const result = await generateArtifact({
      orgId: req.org!.id,
      opportunityId: params.opportunityId!,
      kind: body.kind,
      question: body.question,
      baseArtifactId: body.baseArtifactId,
      userId: req.user!.id,
    });
    res.status(201).json(result);
  }),
);

artifactsRouter.post(
  '/orgs/:orgId/artifacts/:artifactId/regenerate',
  requireAuth,
  requireOrg,
  requireRole('owner', 'admin', 'member'),
  asyncHandler(async (req, res) => {
    const params = paramsSchema.parse(req.params);
    const result = await regenerateArtifact({
      orgId: req.org!.id,
      artifactId: params.artifactId!,
      userId: req.user!.id,
    });
    res.status(201).json(result);
  }),
);

artifactsRouter.patch(
  '/orgs/:orgId/artifacts/:artifactId',
  requireAuth,
  requireOrg,
  requireRole('owner', 'admin', 'member'),
  asyncHandler(async (req, res) => {
    const params = paramsSchema.parse(req.params);
    const body = z.object({ content: artifactContentSchema }).parse(req.body);
    const result = await updateArtifactContent({
      orgId: req.org!.id,
      artifactId: params.artifactId!,
      content: body.content,
      userId: req.user!.id,
    });
    res.json(result);
  }),
);

artifactsRouter.post(
  '/orgs/:orgId/artifacts/:artifactId/approve',
  requireAuth,
  requireOrg,
  requireRole('owner', 'admin', 'member'),
  asyncHandler(async (req, res) => {
    const params = paramsSchema.parse(req.params);
    const artifact = await approveArtifact({
      orgId: req.org!.id,
      artifactId: params.artifactId!,
      userId: req.user!.id,
    });
    res.json({ artifact });
  }),
);

artifactsRouter.get(
  '/orgs/:orgId/artifacts/:artifactId/export',
  requireAuth,
  requireOrg,
  asyncHandler(async (req, res) => {
    const params = paramsSchema.parse(req.params);
    const result = await exportArtifactPdf({
      orgId: req.org!.id,
      artifactId: params.artifactId!,
      userId: req.user!.id,
    });
    res.json(result);
  }),
);

artifactsRouter.get(
  '/orgs/:orgId/artifacts/:artifactId/diff',
  requireAuth,
  requireOrg,
  asyncHandler(async (req, res) => {
    const params = paramsSchema.parse(req.params);
    const result = await diffArtifact(req.org!.id, params.artifactId!);
    res.json(result);
  }),
);
