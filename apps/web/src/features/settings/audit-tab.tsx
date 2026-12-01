import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Search, ShieldCheck } from 'lucide-react';
import type { Json } from '@workos/db';
import type { OrgSummary } from '@/app/auth';
import { getSupabase } from '@/lib/supabase/client';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { InlineAlert } from '@/components/ui/inline-alert';
import { Skeleton } from '@/components/ui/skeleton';

interface AuditRow {
  id: string;
  actor_id: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  before: Json;
  after: Json;
  created_at: string;
}

function actionTone(action: string): 'success' | 'warning' | 'danger' | 'info' | 'neutral' {
  if (action.includes('approved') || action.includes('exported') || action.includes('generated')) return 'success';
  if (action.includes('removed') || action.includes('delete') || action.includes('cancelled')) return 'danger';
  if (action.includes('role') || action.includes('invitation')) return 'warning';
  return 'info';
}

function pretty(value: Json): string {
  if (value == null) return '—';
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

export function AuditTab({ org }: { org: OrgSummary }) {
  const canView = org.role === 'owner' || org.role === 'admin';
  const [search, setSearch] = useState('');

  const auditQuery = useQuery({
    queryKey: ['audit', org.id],
    enabled: canView,
    queryFn: async () => {
      const { data, error } = await getSupabase()
        .schema('workos').from('audit_log')
        .select('*')
        .eq('org_id', org.id)
        .order('created_at', { ascending: false })
        .limit(150);
      if (error) throw error;
      return (data ?? []) as unknown as AuditRow[];
    },
  });

  const actorIds = useMemo(
    () => [...new Set((auditQuery.data ?? []).map((row) => row.actor_id).filter((id): id is string => Boolean(id)))],
    [auditQuery.data],
  );

  const profilesQuery = useQuery({
    queryKey: ['audit-actors', org.id, actorIds],
    enabled: canView && actorIds.length > 0,
    queryFn: async () => {
      const { data, error } = await getSupabase()
        .from('profiles')
        .select('id,full_name')
        .in('id', actorIds);
      if (error) throw error;
      return data ?? [];
    },
  });

  const actorNames = useMemo(
    () => new Map((profilesQuery.data ?? []).map((row) => [row.id, row.full_name])),
    [profilesQuery.data],
  );

  const rows = useMemo(() => {
    const query = search.trim().toLowerCase();
    return (auditQuery.data ?? []).filter((row) => {
      if (!query) return true;
      return `${row.action} ${row.entity_type} ${row.entity_id ?? ''} ${actorNames.get(row.actor_id ?? '') ?? ''}`
        .toLowerCase()
        .includes(query);
    });
  }, [auditQuery.data, search, actorNames]);

  if (!canView) {
    return (
      <InlineAlert tone="info" title="Admins only">
        Audit history is visible to owners and admins.
      </InlineAlert>
    );
  }

  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-accent" aria-hidden />
          <h2 className="text-sm font-semibold">Audit log</h2>
          <Badge tone="neutral">{rows.length}</Badge>
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" aria-hidden />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Filter actions"
            className="pl-8"
          />
        </div>
      </div>

      {auditQuery.isLoading ? (
        <div className="mt-4 space-y-2">
          <Skeleton className="h-14" />
          <Skeleton className="h-14" />
          <Skeleton className="h-14" />
        </div>
      ) : auditQuery.isError ? (
        <InlineAlert tone="danger" title="Could not load audit log" className="mt-3">
          {auditQuery.error instanceof Error ? auditQuery.error.message : 'Unknown error'}
        </InlineAlert>
      ) : rows.length === 0 ? (
        <p className="mt-4 rounded-card border border-dashed border-border p-6 text-center text-sm text-muted">
          No audit entries match.
        </p>
      ) : (
        <ul className="mt-4 divide-y divide-border">
          {rows.map((row) => (
            <li key={row.id} className="py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={actionTone(row.action)}>{row.action}</Badge>
                  <span className="text-xs text-muted">
                    {row.entity_type}
                    {row.entity_id ? ` · ${row.entity_id.slice(0, 8)}` : ''}
                  </span>
                </div>
                <span className="text-[11px] text-muted">
                  {new Date(row.created_at).toLocaleString()}
                </span>
              </div>
              <div className="mt-1 text-[11px] text-muted">
                by {row.actor_id ? (actorNames.get(row.actor_id) ?? row.actor_id.slice(0, 8)) : 'system'}
              </div>
              {row.before != null || row.after != null ? (
                <details className="mt-1.5 rounded-md border border-border p-2 text-[10px]">
                  <summary className="cursor-pointer text-muted">Details</summary>
                  <div className="mt-2 grid gap-2 sm:grid-cols-2">
                    <div>
                      <div className="font-medium text-muted">Before</div>
                      <pre className="mt-1 overflow-x-auto whitespace-pre-wrap">{pretty(row.before)}</pre>
                    </div>
                    <div>
                      <div className="font-medium text-muted">After</div>
                      <pre className="mt-1 overflow-x-auto whitespace-pre-wrap">{pretty(row.after)}</pre>
                    </div>
                  </div>
                </details>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
