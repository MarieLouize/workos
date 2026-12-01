import { createHash, randomBytes } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { HttpError, asyncHandler } from '../errors.js';
import { env } from '../env.js';
import { requireAuth, requireOrg, requireRole } from '../middleware/auth.js';
import { serviceClient } from '../supabase.js';
import { enforceSeatLimit } from '../services/usage.js';

export const invitationsRouter = Router();

const createInviteSchema = z.object({
  email: z.string().trim().email().max(320),
  role: z.enum(['admin', 'member', 'viewer']).default('member'),
});

invitationsRouter.post(
  '/orgs/:orgId/invitations',
  requireAuth,
  requireOrg,
  requireRole('owner', 'admin'),
  asyncHandler(async (req, res) => {
    const body = createInviteSchema.parse(req.body);
    const orgId = req.org!.id;
    await enforceSeatLimit(orgId);
    const email = body.email.toLowerCase();

    const token = randomBytes(32).toString('base64url');
    const tokenHash = createHash('sha256').update(token).digest('hex');
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    const { data, error } = await serviceClient()
      .from('invitations')
      .insert({
        org_id: orgId,
        email,
        role: body.role,
        token_hash: tokenHash,
        status: 'pending',
        invited_by: req.user!.id,
        expires_at: expiresAt.toISOString(),
      })
      .select('id')
      .single();

    if (error) {
      if (error.code === '23505') {
        throw new HttpError(409, 'invite_exists', 'A pending invitation already exists for this email');
      }
      throw new HttpError(500, 'invite_failed', error.message);
    }

    await serviceClient().schema('workos').from('audit_log').insert({
      org_id: orgId,
      actor_id: req.user!.id,
      action: 'invitation.created',
      entity_type: 'invitation',
      entity_id: data.id,
      after: { email, role: body.role, expires_at: expiresAt.toISOString() },
    });

    const base = env().WEB_APP_URL.replace(/\/$/, '');
    res.status(201).json({
      id: data.id,
      inviteUrl: `${base}/invite/${token}`,
      expiresAt: expiresAt.toISOString(),
    });
  }),
);
