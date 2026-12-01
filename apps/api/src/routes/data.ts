import { Router } from 'express';
import { z } from 'zod';
import { HttpError, asyncHandler } from '../errors.js';
import { requireAuth, requireOrg, requireRole } from '../middleware/auth.js';
import { serviceClient } from '../supabase.js';
import { usageSummary } from '../services/usage.js';

export const dataRouter = Router();

const paramsSchema = z.object({ orgId: z.string().uuid() });

const EXPORT_TABLES = [
  'org_members',
  'teams',
  'team_members',
  'invitations',
  'career_profiles',
  'context_facts',
  'context_documents',
  'direction_presets',
  'search_profiles',
  'search_profile_versions',
  'target_companies',
  'scrape_runs',
  'scrape_run_items',
  'opportunities',
  'applications',
  'artifacts',
  'artifact_claims',
  'llm_runs',
  'signals',
  'content_pieces',
  'post_metrics',
  'usage_counters',
  'audit_log',
] as const;

const WORKOS_TABLES = new Set<string>([
  'career_profiles',
  'context_facts',
  'context_documents',
  'direction_presets',
  'search_profiles',
  'search_profile_versions',
  'target_companies',
  'scrape_runs',
  'scrape_run_items',
  'opportunities',
  'applications',
  'artifacts',
  'artifact_claims',
  'llm_runs',
  'signals',
  'content_pieces',
  'post_metrics',
  'usage_counters',
  'audit_log',
]);

async function tableRows(table: string, orgId: string): Promise<unknown[]> {
  type TableClient = {
    from: (name: string) => {
      select: (columns: string) => {
        eq: (column: string, value: string) => {
          limit: (value: number) => Promise<{
            data: unknown[] | null;
            error: { message: string } | null;
          }>;
        };
      };
    };
  };

  const client = (WORKOS_TABLES.has(table)
    ? serviceClient().schema('workos')
    : serviceClient()) as unknown as TableClient;

  const { data, error } = await client.from(table).select('*').eq('org_id', orgId).limit(5000);
  if (error) throw new HttpError(500, 'export_failed', `${table}: ${error.message}`);
  return data ?? [];
}

dataRouter.get(
  '/orgs/:orgId/usage',
  requireAuth,
  requireOrg,
  asyncHandler(async (req, res) => {
    const params = paramsSchema.parse(req.params);
    res.json(await usageSummary(params.orgId));
  }),
);

dataRouter.get(
  '/orgs/:orgId/export',
  requireAuth,
  requireOrg,
  requireRole('owner', 'admin'),
  asyncHandler(async (req, res) => {
    const params = paramsSchema.parse(req.params);

    const { data: org, error: orgError } = await serviceClient()
      .from('organizations')
      .select('*')
      .eq('id', params.orgId)
      .maybeSingle();
    if (orgError) throw new HttpError(500, 'export_failed', orgError.message);
    if (!org) throw new HttpError(404, 'org_not_found', 'Organization not found');

    const entries = await Promise.all(
      EXPORT_TABLES.map(async (table) => [table, await tableRows(table, params.orgId)] as const),
    );
    const tables = Object.fromEntries(entries);

    await serviceClient().schema('workos').from('audit_log').insert({
      org_id: params.orgId,
      actor_id: req.user!.id,
      action: 'org.exported',
      entity_type: 'organization',
      entity_id: params.orgId,
      after: { tables: EXPORT_TABLES.length },
    });

    const body = JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        schema: 'workos-export.v1',
        organization: org,
        tables,
      },
      null,
      2,
    );

    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename="workos-${org.slug}-export.json"`);
    res.send(body);
  }),
);

async function removeStoragePrefix(bucket: string, prefix: string): Promise<void> {
  const storage = serviceClient().storage.from(bucket);
  const { data, error } = await storage.list(prefix, { limit: 1000 });
  if (error || !data) return;

  const files: string[] = [];
  const folders: string[] = [];
  for (const item of data) {
    const path = `${prefix}/${item.name}`;
    if (item.id) files.push(path);
    else folders.push(path);
  }

  if (files.length > 0) await storage.remove(files);
  for (const folder of folders) await removeStoragePrefix(bucket, folder);
}

dataRouter.delete(
  '/orgs/:orgId',
  requireAuth,
  requireOrg,
  requireRole('owner'),
  asyncHandler(async (req, res) => {
    const params = paramsSchema.parse(req.params);
    const body = z.object({ confirmSlug: z.string().trim().min(1) }).parse(req.body);

    const { data: org, error } = await serviceClient()
      .from('organizations')
      .select('id,slug,name')
      .eq('id', params.orgId)
      .maybeSingle();
    if (error) throw new HttpError(500, 'org_lookup_failed', error.message);
    if (!org) throw new HttpError(404, 'org_not_found', 'Organization not found');
    if (body.confirmSlug !== org.slug) {
      throw new HttpError(409, 'confirmation_mismatch', 'Type the exact organization slug to confirm');
    }

    await removeStoragePrefix('artifacts', params.orgId);

    const { error: deleteError } = await serviceClient()
      .from('organizations')
      .delete()
      .eq('id', params.orgId);
    if (deleteError) throw new HttpError(500, 'org_delete_failed', deleteError.message);

    res.json({ ok: true, deleted: org.slug });
  }),
);
