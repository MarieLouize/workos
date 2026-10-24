import { Router } from 'express';
import { HttpError, asyncHandler } from '../errors.js';
import { requireAuth } from '../middleware/auth.js';
import { serviceClient } from '../supabase.js';

export const meRouter = Router();

meRouter.get(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = req.user!;

    const { data: memberships, error: membershipError } = await serviceClient()
      .from('org_members')
      .select('org_id,role,status,joined_at')
      .eq('user_id', user.id)
      .eq('status', 'active');

    if (membershipError) throw new HttpError(500, 'membership_lookup_failed', membershipError.message);

    const orgIds = (memberships ?? []).map((membership) => membership.org_id);
    const { data: orgs, error: orgError } =
      orgIds.length > 0
        ? await serviceClient()
            .from('organizations')
            .select('id,name,slug,plan,created_at')
            .in('id', orgIds)
        : { data: [], error: null };

    if (orgError) throw new HttpError(500, 'org_lookup_failed', orgError.message);

    const byId = new Map((orgs ?? []).map((org) => [org.id, org]));

    res.json({
      user,
      orgs: (memberships ?? [])
        .map((membership) => {
          const org = byId.get(membership.org_id);
          return org ? { ...org, role: membership.role, joined_at: membership.joined_at } : null;
        })
        .filter(Boolean),
    });
  }),
);
