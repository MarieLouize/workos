import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Clock, Play, RefreshCw, Save } from 'lucide-react';
import { useCurrentOrg } from '@/app/use-current-org';
import { apiFetch } from '@/lib/api/client';
import { PageContainer } from '@/app/app-shell';
import { PageHeader } from '@/components/ui/page-header';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { EmptyState } from '@/components/ui/empty-state';
import { InlineAlert } from '@/components/ui/inline-alert';
import { Skeleton } from '@/components/ui/skeleton';

interface SyncSchedule {
  org_id: string;
  enabled: boolean;
  cron: string;
  timezone: string;
  max_results: number;
  last_enqueued_at: string | null;
  created_at: string;
  updated_at: string;
  next_run_at: string | null;
}

interface SyncSourceStat {
  status: string;
  fetched: number;
  inserted: number;
  updated: number;
  skipped: number;
  durationMs: number;
  error?: string;
}

interface SyncStats {
  profiles: number;
  fetched: number;
  inserted: number;
  updated: number;
  skipped: number;
  byDirection: Record<string, number>;
  sources: Record<string, SyncSourceStat>;
}

interface SyncChildRun {
  id: string;
  search_profile_id: string | null;
  profile_name: string;
  status: string;
  error: string | null;
  started_at: string | null;
  finished_at: string | null;
  created_at: string;
}

interface SyncRun {
  id: string;
  trigger: string;
  status: string;
  error: string | null;
  started_at: string | null;
  finished_at: string | null;
  created_at: string;
  runs: SyncChildRun[];
  stats: SyncStats;
}

interface SyncState {
  schedule: SyncSchedule;
  latest: SyncRun | null;
  recent: Array<Omit<SyncRun, 'runs' | 'stats'>>;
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

function formatDate(value: string | null): string {
  if (!value) return '—';
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value));
}

export function SyncPage() {
  const org = useCurrentOrg();
  const queryClient = useQueryClient();
  const [form, setForm] = useState({ enabled: true, cron: '0 7 * * *', timezone: 'UTC', maxResults: 100 });
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const syncQuery = useQuery({
    queryKey: ['sync', org.id],
    queryFn: () => apiFetch<SyncState>(`/v1/orgs/${org.id}/sync`, {}, org.id),
    refetchInterval: (query) => {
      const data = query.state.data as SyncState | undefined;
      return data?.latest && ['queued', 'running'].includes(data.latest.status) ? 2000 : false;
    },
  });

  useEffect(() => {
    const schedule = syncQuery.data?.schedule;
    if (!schedule) return;
    setForm({
      enabled: schedule.enabled,
      cron: schedule.cron,
      timezone: schedule.timezone,
      maxResults: schedule.max_results,
    });
  }, [syncQuery.data?.schedule]);

  const runMutation = useMutation({
    mutationFn: () => apiFetch<{ run: unknown }>(`/v1/orgs/${org.id}/sync/run`, { method: 'POST' }, org.id),
    onSuccess: async () => {
      setError(null);
      setSuccess('Sync queued across all active profiles.');
      await queryClient.invalidateQueries({ queryKey: ['sync', org.id] });
      await queryClient.invalidateQueries({ queryKey: ['opportunities', org.id] });
    },
    onError: (mutationError) =>
      setError(mutationError instanceof Error ? mutationError.message : 'Could not start sync'),
  });

  const saveMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ schedule: SyncSchedule }>(
        `/v1/orgs/${org.id}/sync/schedule`,
        { method: 'PATCH', body: JSON.stringify(form) },
        org.id,
      ),
    onSuccess: async () => {
      setError(null);
      setSuccess('Sync schedule saved.');
      await queryClient.invalidateQueries({ queryKey: ['sync', org.id] });
    },
    onError: (mutationError) =>
      setError(mutationError instanceof Error ? mutationError.message : 'Could not save schedule'),
  });

  if (syncQuery.isLoading) {
    return (
      <PageContainer>
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-64" />
      </PageContainer>
    );
  }

  if (syncQuery.isError) {
    return (
      <PageContainer>
        <InlineAlert tone="danger" title="Could not load sync state">
          {syncQuery.error instanceof Error ? syncQuery.error.message : 'Unknown error'}
        </InlineAlert>
      </PageContainer>
    );
  }

  const state = syncQuery.data;
  if (!state) {
    return (
      <PageContainer>
        <InlineAlert tone="danger" title="Could not load sync state">
          The API returned no sync data. Check that the `/api` function is deployed and reachable.
        </InlineAlert>
      </PageContainer>
    );
  }

  const latest = state.latest;
  const active = latest ? ['queued', 'running'].includes(latest.status) : false;

  return (
    <PageContainer>
      <PageHeader
        title="Sync"
        description="One scheduled scrape across every active search profile plus the built-in EMEA profile. Individual profile runs live in Search Studio for testing."
        meta={<Badge tone={active ? 'info' : 'neutral'}>{active ? 'sync in progress' : 'ready'}</Badge>}
        actions={
          <Button
            variant="primary"
            onClick={() => runMutation.mutate()}
            loading={runMutation.isPending}
            disabled={active || org.role === 'viewer'}
          >
            <Play className="h-4 w-4" aria-hidden />
            Run all now
          </Button>
        }
      />

      {error ? <InlineAlert tone="danger" title="Sync error">{error}</InlineAlert> : null}
      {success ? <InlineAlert tone="success" title="Done">{success}</InlineAlert> : null}

      <div className="grid gap-4 lg:grid-cols-[0.9fr_1.1fr]">
        <Card className="space-y-3 p-4">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-accent" aria-hidden />
            <div>
              <h2 className="text-sm font-semibold">Schedule</h2>
              <p className="text-xs text-muted">Default: daily at 07:00 UTC. Edit the cron and timezone below.</p>
            </div>
          </div>

          <label className="flex items-start justify-between gap-3 rounded-card border border-border p-3">
            <div>
              <div className="text-sm font-medium">Enabled</div>
              <div className="text-xs text-muted">Paused schedules do not enqueue sync runs.</div>
            </div>
            <input
              type="checkbox"
              className="mt-1 h-4 w-4"
              checked={form.enabled}
              onChange={(event) => setForm((current) => ({ ...current, enabled: event.target.checked }))}
            />
          </label>

          <FormField label="Cron" htmlFor="sync-cron" hint="Standard five-field cron.">
            <Input
              id="sync-cron"
              value={form.cron}
              onChange={(event) => setForm((current) => ({ ...current, cron: event.target.value }))}
              className="font-mono"
            />
          </FormField>
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label="Timezone" htmlFor="sync-timezone">
              <Input
                id="sync-timezone"
                value={form.timezone}
                onChange={(event) => setForm((current) => ({ ...current, timezone: event.target.value }))}
                placeholder="Africa/Lagos"
              />
            </FormField>
            <FormField label="Max results per profile" htmlFor="sync-max">
              <Input
                id="sync-max"
                type="number"
                min={1}
                max={1000}
                value={form.maxResults}
                onChange={(event) => setForm((current) => ({ ...current, maxResults: Number(event.target.value) }))}
              />
            </FormField>
          </div>

          <div className="rounded-card border border-border bg-surface-2 p-3 text-xs text-muted">
            <div>Next run: <span className="text-fg">{state.schedule.next_run_at ? formatDate(state.schedule.next_run_at) : 'invalid schedule'}</span></div>
            <div>Last enqueued: <span className="text-fg">{formatDate(state.schedule.last_enqueued_at)}</span></div>
          </div>

          <Button
            variant="secondary"
            onClick={() => saveMutation.mutate()}
            loading={saveMutation.isPending}
            disabled={org.role === 'viewer'}
          >
            <Save className="h-4 w-4" aria-hidden />
            Save schedule
          </Button>
        </Card>

        <Card className="space-y-3 p-4">
          <div className="flex items-center gap-2">
            <RefreshCw className="h-4 w-4 text-accent" aria-hidden />
            <div>
              <h2 className="text-sm font-semibold">Latest sync</h2>
              <p className="text-xs text-muted">Aggregated across every active profile in this run.</p>
            </div>
          </div>

          {!latest ? (
            <EmptyState
              icon={RefreshCw}
              title="No sync runs yet"
              description="Run all now or wait for the next scheduled sync."
            />
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={statusTone(latest.status)}>{latest.status}</Badge>
                <Badge tone="neutral">{latest.trigger}</Badge>
                <span className="text-xs text-muted">{formatDate(latest.created_at)}</span>
                {latest.error ? <span className="text-xs text-danger">{latest.error}</span> : null}
              </div>

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                {[
                  ['Profiles', latest.stats.profiles],
                  ['Fetched', latest.stats.fetched],
                  ['New', latest.stats.inserted],
                  ['Updated', latest.stats.updated],
                  ['Skipped', latest.stats.skipped],
                ].map(([label, value]) => (
                  <div key={label} className="rounded-card border border-border p-2">
                    <div className="text-[10px] uppercase tracking-wider text-muted">{label}</div>
                    <div className="text-lg font-semibold">{value}</div>
                  </div>
                ))}
              </div>

              <div className="space-y-2">
                <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted">Profile runs</h3>
                {latest.runs.map((run) => (
                  <div key={run.id} className="rounded-card border border-border p-2.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Badge tone={statusTone(run.status)}>{run.status}</Badge>
                        <span className="font-medium">{run.profile_name}</span>
                      </div>
                      <span className="text-muted">{formatDate(run.created_at)}</span>
                    </div>
                    {run.error ? <p className="mt-1 text-danger">{run.error}</p> : null}
                  </div>
                ))}
              </div>

              {Object.keys(latest.stats.sources).length > 0 ? (
                <div className="space-y-1.5">
                  <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted">Sources</h3>
                  {Object.entries(latest.stats.sources).map(([name, source]) => (
                    <div key={name} className="flex flex-wrap items-center justify-between gap-2 rounded-card border border-border px-2.5 py-1.5 text-[11px]">
                      <div className="flex items-center gap-2">
                        <Badge tone={source.status === 'succeeded' ? 'success' : 'danger'}>{source.status}</Badge>
                        <span className="font-medium">{name}</span>
                      </div>
                      <span className="text-muted">
                        {source.fetched} fetched · {source.inserted} new · {source.updated} updated · {source.skipped} skipped
                      </span>
                      {source.error ? <span className="w-full text-danger">{source.error}</span> : null}
                    </div>
                  ))}
                </div>
              ) : null}
            </>
          )}
        </Card>
      </div>

      <Card className="p-4">
        <h2 className="text-sm font-semibold">Recent syncs</h2>
        {state.recent.length === 0 ? (
          <p className="mt-2 text-xs text-muted">No sync history yet.</p>
        ) : (
          <div className="mt-2 space-y-1.5">
            {state.recent.map((run) => (
              <div key={run.id} className="flex flex-wrap items-center justify-between gap-2 rounded-card border border-border px-2.5 py-1.5 text-[11px]">
                <div className="flex items-center gap-2">
                  <Badge tone={statusTone(run.status)}>{run.status}</Badge>
                  <Badge tone="neutral">{run.trigger}</Badge>
                  <span className="text-muted">{formatDate(run.created_at)}</span>
                </div>
                <span className="text-muted">
                  {run.finished_at ? `finished ${formatDate(run.finished_at)}` : run.started_at ? `started ${formatDate(run.started_at)}` : 'queued'}
                </span>
              </div>
            ))}
          </div>
        )}
      </Card>
    </PageContainer>
  );
}
