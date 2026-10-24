import type { NextFunction, Request, Response } from 'express';
import { HttpError, asyncHandler } from '../errors.js';
import { authClient, serviceClient } from '../supabase.js';

export interface AuthUser {
  id: string;
  email: string | null;
}

export interface OrgContext {
  id: string;
  role: 'owner' | 'admin' | 'member' | 'viewer';
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
      org?: OrgContext;
    }
  }
}

export const requireAuth = asyncHandler(async (req: Request, _res: Response, next: NextFunction) => {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    throw new HttpError(401, 'unauthorized', 'Missing bearer token');
  }

  const token = header.slice('Bearer '.length).trim();
  if (!token) throw new HttpError(401, 'unauthorized', 'Missing bearer token');

  const { data, error } = await authClient().auth.getUser(token);
  if (error || !data.user) {
    throw new HttpError(401, 'unauthorized', 'Invalid or expired token');
  }

  req.user = { id: data.user.id, email: data.user.email ?? null };
  next();
});

/**
 * Resolves the tenant from the route param or X-Org-Id header, then verifies an
 * active membership. Never trusts an org id supplied in the request body.
 */
export const requireOrg = asyncHandler(async (req: Request, _res: Response, next: NextFunction) => {
  if (!req.user) throw new HttpError(401, 'unauthorized', 'Not authenticated');

  const paramOrg = typeof req.params.orgId === 'string' ? req.params.orgId : undefined;
  const headerOrg = typeof req.headers['x-org-id'] === 'string' ? req.headers['x-org-id'] : undefined;
  const orgId = headerOrg ?? paramOrg;

  if (!orgId) throw new HttpError(400, 'org_required', 'Provide an organization id');
  if (paramOrg && headerOrg && paramOrg !== headerOrg) {
    throw new HttpError(400, 'org_mismatch', 'X-Org-Id does not match the route organization');
  }
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(orgId)) {
    throw new HttpError(400, 'invalid_org', 'Invalid organization id');
  }

  const { data, error } = await serviceClient()
    .from('org_members')
    .select('role,status')
    .eq('org_id', orgId)
    .eq('user_id', req.user.id)
    .maybeSingle();

  if (error) throw new HttpError(500, 'membership_lookup_failed', error.message);
  if (!data || data.status !== 'active') {
    throw new HttpError(403, 'forbidden', 'You do not have access to this organization');
  }

  req.org = { id: orgId, role: data.role as OrgContext['role'] };
  next();
});

export function requireRole(...roles: OrgContext['role'][]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.org) {
      next(new HttpError(401, 'unauthorized', 'Organization context missing'));
      return;
    }
    if (!roles.includes(req.org.role)) {
      next(new HttpError(403, 'forbidden', 'Your role cannot perform this action'));
      return;
    }
    next();
  };
}
