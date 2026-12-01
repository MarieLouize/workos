import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  GitCompare,
  Loader2,
  Play,
  RotateCcw,
  Square,
  XCircle,
} from 'lucide-react';
import type { RunDiff, RunStats } from '@workos/core';
import type { ScrapeRunRow } from '@workos/db';
import type { OrgSummary } from '@/app/auth';
import { getSupabase } from '@/lib/supabase/client';
import { apiFetch } from '@/lib/api/client';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { InlineAlert } from '@/components/ui/inline-alert';
import { Skeleton } from '@/components/ui/skeleton';
import { Stat } from '@/components/ui/stat';

const ACTIVE = new Set(['queued', 'running']);

function statsOf(run: ScrapeRunRow): Partial<RunStats> {
  if (run.stats && typeof run.stats === 'object' && !Array.isArray(run.stats)) {
    return run.stats as unknown as Partial<RunStats>;
  }
  return {};
}

function statusTone(status: string): 'success' | 'warning' | 'danger' | 'info' | 'neutral' {
  switch (status) {
    case 'completed':
      return 'success';
    case 'running':
      return 'info';
    case 'queued':
      return 'warning';
    case 'failed':
      return 'danger';
    default:
      return 'neutral';
  }
}

function StatusBadge({ status }: { status: string }) {
  return (
    <Badge tone={statusTone(status)}>
      {status === 'running' ? <Loader2 className="h-3 w-3 animate-spin" aria-hidden /> : null}
      {status}
    </Badge>
  );
}

function SourceRows({ run }: { run: ScrapeRunRow }) {
  const sources = statsOf(run).sources ?? {};
  const entries = Object.entries(sources);
  if (entries.length === 0) return null;

  return (
    <div className="mt-3 space-y-1.5">
      {entries.map(([name, source]) => (
        <div key={name} className="flex flex-wrap items-center justify-between gap-2 rounded-card border border-border px-2.5 py-1.5 text-[11px]">
          <div className="flex items-center gap-2">
            <Badge tone={source.status === 'succeeded' ? 'success' : 'danger'}>{source.status}</Badge>
            <span className="font-medium">{name}</span>
            {source.error ? <span className="text-danger">{source.error}</span> : null}
          </div>
          <span className="text-muted">
            {source.fetched} fetched · {source.inserted} new · {source.updated} updated · {source.skipped} skipped
            {source.durationMs ? ` · ${(source.durationMs / 1000).toFixed(1)}s` : ''}
          </span>
        </div>
      ))}
    </div>
  );
}

function RunRow({
  run,
  onCancel,
  onRetry,
  onDiff,
  busy,
}: {
  run: ScrapeRunRow;
  onCancel: () => void;
  onRetry: () => void;
  onDiff: () => void;
  busy: boolean;
}) {
  const stats = statsOf(run);
  const active = ACTIVE.has(run.status);

  return (
    <div className="rounded-card border border-border p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={run.status} />
          <Badge tone="neutral">{run.trigger}</Badge>
          <span className="text-[11px] text-muted">
            {new Date(run.created_at).toLocaleString()}
          </span>
        </div>
        <div className="flex items-center gap-1">
          {active ? (
            <Button variant="ghost" size="sm" onClick={onCancel} disabled={busy}>
              <Square className="h-3.5 w-3.5" aria-hidden />
              Cancel
            </Button>
          ) : null}
          {run.status === 'failed' || run.status === 'cancelled' ? (
            <Button variant="ghost" size="sm" onClick={onRetry} disabled={busy}>
              <RotateCcw className="h-3.5 w-3.5" aria-hidden />
              Retry
            </Button>
          ) : null}
          {run.status === 'completed' ? (
            <Button variant="ghost" size="sm" onClick={onDiff} disabled={busy}>
              <GitCompare className="h-3.5 w-3.5" aria-hidden />
              Diff
            </Button>
          ) : null}
        </div>
      </div>

      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted">
        <span>{stats.fetched ?? 0} fetched</span>
        <span>{stats.inserted ?? 0} new</span>
        <span>{stats.updated ?? 0} updated</span>
        <span>{stats.skipped ?? 0} skipped</span>
        {run.error ? <span className="text-danger">{run.error}</span> : null}
      </div>

      {run.status === 'running' || run.status === 'completed' || run.status === 'failed' ? (
        <SourceRows run={run} />
      ) : null}
    </div>
  );
}

export function RunPanel({
  org,
  profileId,
  profileActive,
  hasUnsavedChanges,
  runsVersion,
}: {
  org: OrgSummary;
  profileId: string;
  profileActive: boolean;
  hasUnsavedChanges?: boolean;
  runsVersion?: number;
}) {
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const [diffRunId, setDiffRunId] = useState<string | null>(null);

  const runsQuery = useQuery({
    queryKey: ['runs', org.id, profileId],
    queryFn: async () => {
      const { data, error: queryError } = await getSupabase()
        .schema('workos').from('scrape_runs')
        .select('*')
        .eq('org_id', org.id)
        .eq('search_profile_id', profileId)
        .order('created_at', { ascending: false })
        .limit(8);
      if (queryError) throw queryError;
      return data ?? [];
    },
    refetchInterval: (query) => {
      const data = query.state.data as ScrapeRunRow[] | undefined;
      return data?.some((run) => ACTIVE.has(run.status)) ? 1500 : false;
    },
  });

  const runs = runsQuery.data ?? [];
  const activeRun = runs.find((run) => ACTIVE.has(run.status));
  const canOperate = org.role !== 'viewer';

  useEffect(() => {
    const channel = getSupabase()
      .channel(`scrape-runs-${profileId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'workos', table: 'scrape_runs', filter: `search_profile_id=eq.${profileId}` },
        () => {
          void queryClient.invalidateQueries({ queryKey: ['runs', org.id, profileId] });
        },
      )
      .subscribe();

    return () => {
      void getSupabase().removeChannel(channel);
    };
  }, [org.id, profileId, queryClient]);

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: ['runs', org.id, profileId] });
    await queryClient.invalidateQueries({ queryKey: ['opportunities', org.id] });
    await queryClient.invalidateQueries({ queryKey: ['search-profiles', org.id] });
    if (runsVersion !== undefined) {
      await queryClient.invalidateQueries({ queryKey: ['search-profile', org.id, profileId] });
    }
  };

  const startMutation = useMutation({
    mutationFn: async () => {
      await apiFetch<{ run: ScrapeRunRow }>(
        `/v1/orgs/${org.id}/search-profiles/${profileId}/run`,
        { method: 'POST' },
        org.id,
      );
    },
    onSuccess: async () => {
      setError(null);
      await invalidate();
    },
    onError: (mutationError) =>
      setError(mutationError instanceof Error ? mutationError.message : 'Could not start run'),
  });

  const cancelMutation = useMutation({
    mutationFn: async (runId: string) => {
      await apiFetch(`/v1/orgs/${org.id}/runs/${runId}/cancel`, { method: 'POST' }, org.id);
    },
    onSuccess: async () => {
      setError(null);
      await invalidate();
    },
    onError: (mutationError) =>
      setError(mutationError instanceof Error ? mutationError.message : 'Could not cancel run'),
  });

  const retryMutation = useMutation({
    mutationFn: async (runId: string) => {
      await apiFetch(`/v1/orgs/${org.id}/runs/${runId}/retry`, { method: 'POST' }, org.id);
    },
    onSuccess: async () => {
      setError(null);
      await invalidate();
    },
    onError: (mutationError) =>
      setError(mutationError instanceof Error ? mutationError.message : 'Could not retry run'),
  });

  const diffQuery = useQuery({
    queryKey: ['run-diff', org.id, diffRunId],
    enabled: Boolean(diffRunId),
    queryFn: async () => {
      return apiFetch<RunDiff>(`/v1/orgs/${org.id}/runs/${diffRunId}/diff`, {}, org.id);
    },
  });

  const busy = startMutation.isPending || cancelMutation.isPending || retryMutation.isPending;

  return (
    <Card className="p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Clock className="h-4 w-4 text-accent" aria-hidden />
          <h2 className="text-sm font-semibold">Runs</h2>
          {activeRun ? <Badge tone="info">in progress</Badge> : null}
          {!profileActive ? <Badge tone="warning">profile paused</Badge> : null}
        </div>
        <Button
          type="button"
          variant="primary"
          size="sm"
          onClick={() => startMutation.mutate()}
          loading={startMutation.isPending}
          disabled={!profileActive || Boolean(activeRun) || !canOperate || Boolean(hasUnsavedChanges)}
        >
          <Play className="h-3.5 w-3.5" aria-hidden />
          Run now
        </Button>
      </div>
      <p className="mt-1 text-xs text-muted">
        Uses the saved snapshot. Matched jobs land in Opportunities. Scheduled runs are unified across all
        active profiles from the <Link className="underline" to={`/${org.slug}/sync`}>Sync page</Link>; use this
        button for a single-profile test.
        {hasUnsavedChanges ? ' Save your edits before running.' : ''}
      </p>

      {error ? (
        <InlineAlert tone="danger" title="Run action failed" className="mt-3">
          {error}
        </InlineAlert>
      ) : null}

      {runsQuery.isLoading ? (
        <div className="mt-3 space-y-2">
          <Skeleton className="h-16" />
          <Skeleton className="h-16" />
        </div>
      ) : runsQuery.isError ? (
        <InlineAlert tone="danger" title="Could not load runs" className="mt-3">
          {runsQuery.error instanceof Error ? runsQuery.error.message : 'Unknown error'}
        </InlineAlert>
      ) : runs.length === 0 ? (
        <p className="mt-4 rounded-card border border-dashed border-border p-4 text-xs text-muted">
          No runs yet. Save the profile, add at least one source, then run it.
        </p>
      ) : (
        <div className="mt-3 space-y-2">
          {runs.map((run) => (
            <RunRow
              key={run.id}
              run={run}
              busy={busy}
              onCancel={() => cancelMutation.mutate(run.id)}
              onRetry={() => retryMutation.mutate(run.id)}
              onDiff={() => setDiffRunId(diffRunId === run.id ? null : run.id)}
            />
          ))}
        </div>
      )}

      {diffRunId ? (
        <div className="mt-4 rounded-card border border-border p-3">
          <div className="flex items-center gap-2">
            <GitCompare className="h-4 w-4 text-accent" aria-hidden />
            <h3 className="text-sm font-semibold">Run diff</h3>
          </div>
          {diffQuery.isLoading ? (
            <div className="mt-2 flex items-center gap-2 text-xs text-muted">
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
              Comparing…
            </div>
          ) : diffQuery.isError ? (
            <InlineAlert tone="danger" title="Could not load diff" className="mt-2">
              {diffQuery.error instanceof Error ? diffQuery.error.message : 'Unknown error'}
            </InlineAlert>
          ) : !diffQuery.data?.hasPrevious ? (
            <p className="mt-2 text-xs text-muted">No previous completed run for this profile.</p>
          ) : (
            <div className="mt-2 space-y-3">
              <div className="grid grid-cols-4 gap-2">
                <Stat label="Added" value={diffQuery.data.addedCount} tone="success" />
                <Stat label="Removed" value={diffQuery.data.removedCount} tone="danger" />
                <Stat label="Changed" value={diffQuery.data.changedCount} tone="warning" />
                <Stat label="Unchanged" value={diffQuery.data.unchanged} />
              </div>
              {[
                ['Added', diffQuery.data.added, CheckCircle2],
                ['Removed', diffQuery.data.removed, XCircle],
                ['Changed', diffQuery.data.changed, AlertTriangle],
              ].map(([label, items, Icon]) => {
                const rows = items as RunDiff['added'];
                if (rows.length === 0) return null;
                const RowIcon = Icon as typeof CheckCircle2;
                return (
                  <div key={String(label)}>
                    <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-muted">
                      <RowIcon className="h-3.5 w-3.5" aria-hidden />
                      {String(label)}
                    </div>
                    <ul className="mt-1 space-y-1 text-xs">
                      {rows.slice(0, 5).map((item) => (
                        <li key={item.opportunityId} className="flex items-center justify-between gap-2">
                          <span className="truncate">
                            {item.title} · {item.company}
                          </span>
                          <span className="shrink-0 text-muted">
                            {item.previousScore != null ? `${item.previousScore} → ` : ''}
                            {item.score}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : null}
    </Card>
  );
}
