import { Router } from 'express';
import { z } from 'zod';
import { HttpError, asyncHandler } from '../errors.js';
import { requireAuth, requireOrg } from '../middleware/auth.js';
import { serviceClient } from '../supabase.js';

export const membersRouter = Router();

const roleSchema = z.enum(['owner', 'admin', 'member', 'viewer']);

const paramsSchema = z.object({
  orgId: z.string().uuid(),
  userId: z.string().uuid(),
});

async function loadMember(orgId: string, userId: string) {
  const { data, error } = await serviceClient()
    .from('org_members')
    .select('*')
    .eq('org_id', orgId)
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw new HttpError(500, 'member_lookup_failed', error.message);
  if (!data) throw new HttpError(404, 'member_not_found', 'Member not found in this organization');
  return data;
}

async function audit(input: {
  orgId: string;
  actorId: string;
  action: string;
  entityId: string;
  before?: unknown;
  after?: unknown;
}) {
  await serviceClient().schema('workos').from('audit_log').insert({
    org_id: input.orgId,
    actor_id: input.actorId,
    action: input.action,
    entity_type: 'org_member',
    entity_id: input.entityId,
    before: (input.before ?? null) as never,
    after: (input.after ?? null) as never,
  });
}

membersRouter.patch(
  '/orgs/:orgId/members/:userId',
  requireAuth,
  requireOrg,
  asyncHandler(async (req, res) => {
    const params = paramsSchema.parse(req.params);
    const body = z.object({ role: roleSchema }).parse(req.body);
    const requester = req.org!;
    const target = await loadMember(params.orgId, params.userId);

    if (requester.role !== 'owner' && requester.role !== 'admin') {
      throw new HttpError(403, 'forbidden', 'Only owners and admins can change roles');
    }
    if (requester.role === 'admin' && (target.role === 'owner' || body.role === 'owner')) {
      throw new HttpError(403, 'forbidden', 'Only an owner can manage owner roles');
    }

    const { data, error } = await serviceClient()
      .from('org_members')
      .update({ role: body.role })
      .eq('id', target.id)
      .eq('org_id', params.orgId)
      .select('*')
      .single();

    if (error) {
      if (error.code === '23514') {
        throw new HttpError(409, 'last_owner', 'The organization must keep at least one active owner');
      }
      throw new HttpError(500, 'member_update_failed', error.message);
    }

    await audit({
      orgId: params.orgId,
      actorId: req.user!.id,
      action: 'member.role_changed',
      entityId: params.userId,
      before: { role: target.role },
      after: { role: data.role },
    });

    res.json({ member: data });
  }),
);

membersRouter.delete(
  '/orgs/:orgId/members/:userId',
  requireAuth,
  requireOrg,
  asyncHandler(async (req, res) => {
    const params = paramsSchema.parse(req.params);
    const requester = req.org!;
    const target = await loadMember(params.orgId, params.userId);
    const isSelf = params.userId === req.user!.id;

    if (!isSelf && requester.role !== 'owner' && requester.role !== 'admin') {
      throw new HttpError(403, 'forbidden', 'Only owners and admins can remove members');
    }
    if (target.role === 'owner') {
      if (requester.role !== 'owner') {
        throw new HttpError(403, 'forbidden', 'Only an owner can remove an owner');
      }
      if (isSelf) {
        throw new HttpError(409, 'transfer_ownership', 'Transfer ownership before leaving the organization');
      }
      const { count, error } = await serviceClient()
        .from('org_members')
        .select('*', { count: 'exact', head: true })
        .eq('org_id', params.orgId)
        .eq('role', 'owner')
        .eq('status', 'active');
      if (error) throw new HttpError(500, 'owner_count_failed', error.message);
      if ((count ?? 0) <= 1) {
        throw new HttpError(409, 'last_owner', 'The organization must keep at least one active owner');
      }
    }

    const { error } = await serviceClient()
      .from('org_members')
      .delete()
      .eq('id', target.id)
      .eq('org_id', params.orgId);
    if (error) throw new HttpError(500, 'member_remove_failed', error.message);

    await audit({
      orgId: params.orgId,
      actorId: req.user!.id,
      action: isSelf ? 'member.left' : 'member.removed',
      entityId: params.userId,
      before: { role: target.role, status: target.status },
    });

    res.json({ ok: true });
  }),
);
