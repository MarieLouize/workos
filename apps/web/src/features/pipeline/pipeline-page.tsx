import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowUpRight,
  Briefcase,
  CheckCircle2,
  MapPin,
  RefreshCw,
  Search,
  XCircle,
} from 'lucide-react';
import type { OpportunityRow } from '@workos/db';
import { useCurrentOrg } from '@/app/use-current-org';
import { getSupabase } from '@/lib/supabase/client';
import { PageContainer } from '@/app/app-shell';
import { PageHeader } from '@/components/ui/page-header';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { EmptyState } from '@/components/ui/empty-state';
import { InlineAlert } from '@/components/ui/inline-alert';
import { Skeleton } from '@/components/ui/skeleton';
import { Progress } from '@/components/ui/progress';
import { Dialog, DialogContent, DialogFooter, DialogHeader } from '@/components/ui/dialog';

const COLUMNS: Array<{ key: OpportunityRow['status']; label: string; tone: 'info' | 'success' | 'warning' | 'danger' | 'neutral' }> = [
  { key: 'new', label: 'New', tone: 'info' },
  { key: 'shortlisted', label: 'Shortlisted', tone: 'success' },
  { key: 'applied', label: 'Applied', tone: 'warning' },
  { key: 'rejected', label: 'Rejected', tone: 'danger' },
  { key: 'archived', label: 'Archived', tone: 'neutral' },
];

interface EvidenceChip {
  directionLabel?: string;
  field?: string;
  term?: string;
  weight?: number;
}

interface BreakdownRow {
  points?: number;
  weight?: number;
  reason?: string;
}

function explanationOf(row: OpportunityRow): {
  evidence: EvidenceChip[];
  breakdown: Record<string, BreakdownRow>;
  exclusionReasons: string[];
} {
  const raw = row.explanation;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { evidence: [], breakdown: {}, exclusionReasons: [] };
  }
  const record = raw as Record<string, unknown>;
  const evidence = Array.isArray(record.evidence) ? (record.evidence as EvidenceChip[]) : [];
  const breakdown =
    record.scoreBreakdown && typeof record.scoreBreakdown === 'object'
      ? (record.scoreBreakdown as Record<string, BreakdownRow>)
      : {};
  const exclusionReasons = Array.isArray(record.exclusionReasons)
    ? (record.exclusionReasons as string[])
    : [];
  return { evidence, breakdown, exclusionReasons };
}

function scoreTone(score: number | null): 'success' | 'info' | 'neutral' {
  if (score === null) return 'neutral';
  if (score >= 75) return 'success';
  if (score >= 50) return 'info';
  return 'neutral';
}

function salary(row: OpportunityRow): string | null {
  if (!row.salary_min && !row.salary_max) return null;
  const currency = row.currency ?? 'USD';
  const format = (value: number) => value.toLocaleString();
  if (row.salary_min && row.salary_max && row.salary_min !== row.salary_max) {
    return `${currency} ${format(row.salary_min)}–${format(row.salary_max)}`;
  }
  return `${currency} ${format(row.salary_min ?? row.salary_max ?? 0)}+`;
}

function ageDays(row: OpportunityRow): number {
  const date = new Date(row.date_posted ?? row.discovered_at);
  return Math.max(0, Math.round((Date.now() - date.getTime()) / 86_400_000));
}

export function PipelinePage() {
  const org = useCurrentOrg();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [direction, setDirection] = useState('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const opportunitiesQuery = useQuery({
    queryKey: ['opportunities', org.id],
    queryFn: async () => {
      const { data, error } = await getSupabase()
        .from('opportunities')
        .select('*')
        .eq('org_id', org.id)
        .order('fit_score', { ascending: false })
        .limit(400);
      if (error) throw error;
      return data ?? [];
    },
  });

  const runsQuery = useQuery({
    queryKey: ['source-health', org.id],
    queryFn: async () => {
      const { data, error } = await getSupabase()
        .from('scrape_runs')
        .select('id,status,stats,created_at,error')
        .eq('org_id', org.id)
        .order('created_at', { ascending: false })
        .limit(12);
      if (error) throw error;
      return data ?? [];
    },
  });

  useEffect(() => {
    const channel = getSupabase()
      .channel(`opportunities-${org.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'opportunities', filter: `org_id=eq.${org.id}` },
        () => {
          void queryClient.invalidateQueries({ queryKey: ['opportunities', org.id] });
        },
      )
      .subscribe();
    return () => {
      void getSupabase().removeChannel(channel);
    };
  }, [org.id, queryClient]);

  const opportunities = opportunitiesQuery.data ?? [];
  const selected = opportunities.find((row) => row.id === selectedId) ?? null;

  const directions = useMemo(
    () => [...new Set(opportunities.map((row) => row.direction).filter((value): value is string => Boolean(value)))],
    [opportunities],
  );

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return opportunities.filter((row) => {
      if (direction !== 'all' && row.direction !== direction) return false;
      if (!query) return true;
      return `${row.title} ${row.company} ${row.location ?? ''}`.toLowerCase().includes(query);
    });
  }, [opportunities, search, direction]);

  const statusMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: OpportunityRow['status'] }) => {
      const { error } = await getSupabase()
        .from('opportunities')
        .update({ status })
        .eq('id', id)
        .eq('org_id', org.id);
      if (error) throw error;
    },
    onSuccess: async () => {
      setActionError(null);
      await queryClient.invalidateQueries({ queryKey: ['opportunities', org.id] });
    },
    onError: (error) =>
      setActionError(error instanceof Error ? error.message : 'Could not update opportunity'),
  });

  const sourceHealth = useMemo(() => {
    const map = new Map<
      string,
      { ok: number; failed: number; lastFetched: number; lastError?: string; lastRunAt: string }
    >();

    for (const run of runsQuery.data ?? []) {
      const stats = run.stats && typeof run.stats === 'object' && !Array.isArray(run.stats)
        ? (run.stats as Record<string, unknown>)
        : {};
      const sources = stats.sources && typeof stats.sources === 'object' && !Array.isArray(stats.sources)
        ? (stats.sources as Record<string, { status?: string; fetched?: number; error?: string }>)
        : {};
      for (const [name, source] of Object.entries(sources)) {
        const current = map.get(name) ?? { ok: 0, failed: 0, lastFetched: 0, lastRunAt: run.created_at };
        if (source.status === 'succeeded') current.ok += 1;
        if (source.status === 'failed') {
          current.failed += 1;
          if (source.error) current.lastError = source.error;
        }
        current.lastFetched += source.fetched ?? 0;
        if (!current.lastRunAt || run.created_at > current.lastRunAt) current.lastRunAt = run.created_at;
        map.set(name, current);
      }
    }

    return [...map.entries()];
  }, [runsQuery.data]);

  const runAction = (status: OpportunityRow['status']) => {
    if (!selected) return;
    statusMutation.mutate({ id: selected.id, status });
  };

  return (
    <PageContainer>
      <PageHeader
        title="Pipeline"
        description="Jobs that passed deterministic filters, with the evidence and score intact."
        meta={<Badge tone="info">{opportunities.length} leads</Badge>}
        actions={
          <>
            <Button asChild variant="secondary" size="sm">
              <Link to={`/${org.slug}/hunt`}>
                <Briefcase className="h-4 w-4" aria-hidden />
                Hunt
              </Link>
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                void queryClient.invalidateQueries({ queryKey: ['opportunities', org.id] });
                void queryClient.invalidateQueries({ queryKey: ['source-health', org.id] });
              }}
            >
              <RefreshCw className="h-4 w-4" aria-hidden />
              Refresh
            </Button>
          </>
        }
      />

      {sourceHealth.length > 0 ? (
        <details className="rounded-card border border-border bg-surface p-4">
          <summary className="cursor-pointer text-sm font-medium">Source health</summary>
          <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {sourceHealth.map(([name, health]) => (
              <div key={name} className="rounded-card border border-border p-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium">{name}</span>
                  <Badge tone={health.failed === 0 ? 'success' : health.ok === 0 ? 'danger' : 'warning'}>
                    {health.ok} ok / {health.failed} failed
                  </Badge>
                </div>
                <div className="mt-1 text-muted">
                  {health.lastFetched} fetched · last {new Date(health.lastRunAt).toLocaleDateString()}
                </div>
                {health.lastError ? (
                  <div className="mt-1 line-clamp-2 text-danger">{health.lastError}</div>
                ) : null}
              </div>
            ))}
          </div>
        </details>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" aria-hidden />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Filter by title, company, or location"
            className="pl-8"
          />
        </div>
        <Select value={direction} onChange={(event) => setDirection(event.target.value)} className="w-auto">
          <option value="all">All directions</option>
          {directions.map((value) => (
            <option key={value} value={value}>
              {value.replace(/_/g, ' ')}
            </option>
          ))}
        </Select>
      </div>

      {actionError ? (
        <InlineAlert tone="danger" title="Could not update">
          {actionError}
        </InlineAlert>
      ) : null}

      {opportunitiesQuery.isLoading ? (
        <div className="grid gap-3 md:grid-cols-3">
          <Skeleton className="h-64" />
          <Skeleton className="h-64" />
          <Skeleton className="h-64" />
        </div>
      ) : opportunitiesQuery.isError ? (
        <InlineAlert tone="danger" title="Could not load pipeline">
          {opportunitiesQuery.error instanceof Error ? opportunitiesQuery.error.message : 'Unknown error'}
        </InlineAlert>
      ) : opportunities.length === 0 ? (
        <EmptyState
          icon={Briefcase}
          title="No jobs in the pipeline yet"
          description="Run a search profile to fill this board. Only jobs that pass your filters are stored."
          action={
            <Button asChild variant="primary">
              <Link to={`/${org.slug}/hunt`}>Open Hunt</Link>
            </Button>
          }
        />
      ) : (
        <div className="flex gap-3 overflow-x-auto pb-2">
          {COLUMNS.map((column) => {
            const rows = filtered.filter((row) => row.status === column.key);
            return (
              <div key={column.key} className="min-w-[250px] flex-1 rounded-card border border-border bg-surface/40 p-2">
                <div className="flex items-center justify-between px-1 py-1">
                  <div className="flex items-center gap-2">
                    <Badge tone={column.tone}>{column.label}</Badge>
                    <span className="text-[11px] text-muted">{rows.length}</span>
                  </div>
                </div>
                <div className="mt-1 space-y-2">
                  {rows.length === 0 ? (
                    <p className="rounded-card border border-dashed border-border p-3 text-center text-[11px] text-muted">
                      Nothing here
                    </p>
                  ) : (
                    rows.map((row) => {
                      const { evidence } = explanationOf(row);
                      return (
                        <button
                          key={row.id}
                          type="button"
                          onClick={() => setSelectedId(row.id)}
                          className="w-full rounded-card border border-border bg-surface p-3 text-left transition-colors hover:border-accent/40"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="truncate text-xs font-semibold">{row.title}</div>
                              <div className="truncate text-[11px] text-muted">{row.company}</div>
                            </div>
                            <Badge tone={scoreTone(row.fit_score)}>{row.fit_score ?? '—'}</Badge>
                          </div>
                          <div className="mt-2 flex flex-wrap gap-1">
                            {row.direction ? <Badge tone="info">{row.direction}</Badge> : null}
                            {row.seniority && row.seniority !== 'unspecified' ? (
                              <Badge tone="neutral">{row.seniority}</Badge>
                            ) : null}
                            {row.location ? (
                              <span className="inline-flex items-center gap-1 text-[10px] text-muted">
                                <MapPin className="h-3 w-3" aria-hidden />
                                {row.location}
                              </span>
                            ) : null}
                          </div>
                          <div className="mt-2 flex items-center justify-between text-[10px] text-muted">
                            <span>{salary(row) ?? 'Salary unlisted'}</span>
                            <span>{ageDays(row)}d</span>
                          </div>
                          {evidence.length > 0 ? (
                            <div className="mt-2 truncate text-[10px] text-muted">
                              {evidence.slice(0, 3).map((item) => item.term).filter(Boolean).join(' · ')}
                            </div>
                          ) : null}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Dialog open={Boolean(selected)} onOpenChange={(open) => { if (!open) setSelectedId(null); }}>
        <DialogContent size="lg">
          {selected ? (
            <>
              <DialogHeader
                title={selected.title}
                description={`${selected.company}${selected.location ? ` · ${selected.location}` : ''}`}
              />
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={scoreTone(selected.fit_score)}>fit {selected.fit_score ?? '—'}</Badge>
                {selected.direction ? <Badge tone="info">{selected.direction}</Badge> : null}
                <Badge tone="neutral">{selected.seniority ?? 'unspecified'}</Badge>
                <Badge tone="neutral">{selected.source}</Badge>
                {selected.date_posted ? <Badge tone="neutral">posted {selected.date_posted}</Badge> : null}
              </div>

              {selected.fit_rationale ? (
                <p className="mt-3 rounded-card border border-border bg-surface-2/40 p-3 text-xs text-muted">
                  {selected.fit_rationale}
                </p>
              ) : null}

              {(() => {
                const { evidence, breakdown, exclusionReasons } = explanationOf(selected);
                return (
                  <div className="mt-4 space-y-4">
                    <div>
                      <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted">Evidence</h3>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {evidence.length > 0 ? (
                          evidence.slice(0, 12).map((item, index) => (
                            <span
                              key={`${item.term}-${index}`}
                              className="rounded-full border border-accent/30 bg-accent/10 px-2 py-0.5 text-[10px]"
                            >
                              {item.directionLabel ? `${item.directionLabel}: ` : ''}
                              {item.term} ({item.field} +{item.weight})
                            </span>
                          ))
                        ) : (
                          <span className="text-xs text-muted">No evidence terms stored.</span>
                        )}
                      </div>
                    </div>

                    <div>
                      <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted">Score breakdown</h3>
                      <div className="mt-2 space-y-2">
                        {Object.entries(breakdown).map(([component, item]) => (
                          <div key={component}>
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="capitalize">{component}</span>
                              <span className="text-muted">
                                {Number(item.points ?? 0).toFixed(1)} / {item.weight ?? 0}
                              </span>
                            </div>
                            <Progress
                              value={item.weight ? (Number(item.points ?? 0) / item.weight) * 100 : 0}
                              className="mt-1"
                              label={`${component} score`}
                            />
                            {item.reason ? <p className="mt-0.5 text-[10px] text-muted">{item.reason}</p> : null}
                          </div>
                        ))}
                      </div>
                    </div>

                    {exclusionReasons.length > 0 ? (
                      <InlineAlert tone="warning" title="Stored exclusion reasons">
                        <ul className="list-disc pl-4">
                          {exclusionReasons.map((reason) => (
                            <li key={reason}>{reason}</li>
                          ))}
                        </ul>
                      </InlineAlert>
                    ) : null}
                  </div>
                );
              })()}

              <DialogFooter>
                <Button asChild variant="secondary" size="sm">
                  <Link to={`/${org.slug}/studio/new?opportunity=${selected.id}&kind=resume`}>
                    Tailor resume
                  </Link>
                </Button>
                <Button asChild variant="secondary" size="sm">
                  <Link to={`/${org.slug}/studio/new?opportunity=${selected.id}&kind=cover_letter`}>
                    Cover letter
                  </Link>
                </Button>
                {selected.url ? (
                  <Button asChild variant="ghost" size="sm">
                    <a href={selected.url} target="_blank" rel="noreferrer">
                      <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
                      Open listing
                    </a>
                  </Button>
                ) : null}
                {selected.status !== 'shortlisted' ? (
                  <Button variant="secondary" size="sm" loading={statusMutation.isPending} onClick={() => runAction('shortlisted')}>
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
                    Shortlist
                  </Button>
                ) : null}
                {selected.status !== 'applied' ? (
                  <Button variant="primary" size="sm" loading={statusMutation.isPending} onClick={() => runAction('applied')}>
                    Mark applied
                  </Button>
                ) : null}
                {selected.status !== 'rejected' ? (
                  <Button variant="danger" size="sm" loading={statusMutation.isPending} onClick={() => runAction('rejected')}>
                    <XCircle className="h-3.5 w-3.5" aria-hidden />
                    Reject
                  </Button>
                ) : null}
                {selected.status !== 'archived' ? (
                  <Button variant="ghost" size="sm" loading={statusMutation.isPending} onClick={() => runAction('archived')}>
                    Archive
                  </Button>
                ) : null}
              </DialogFooter>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </PageContainer>
  );
}
