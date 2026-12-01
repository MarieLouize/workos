import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowUpRight,
  Briefcase,
  LayoutGrid,
  List,
  MapPin,
  RefreshCw,
  Search,
} from 'lucide-react';
import type { OpportunityRow } from '@workos/db';
import { useCurrentOrg } from '@/app/use-current-org';
import { useAuth } from '@/app/auth';
import { useActiveCareerProfile } from '@/app/career-profile';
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
import { COLUMNS, ageDays, explanationOf, salary, scoreTone } from './opportunity-utils';

type ViewMode = 'list' | 'board';
type ScopeMode = 'all' | 'current';

function statusTone(status: string): 'success' | 'warning' | 'danger' | 'info' | 'neutral' {
  switch (status) {
    case 'shortlisted':
      return 'success';
    case 'applied':
      return 'warning';
    case 'rejected':
      return 'danger';
    case 'new':
      return 'info';
    default:
      return 'neutral';
  }
}

function snippet(row: OpportunityRow): string {
  const text = typeof row.description === 'string' ? row.description : '';
  return text.replace(/\s+/g, ' ').trim().slice(0, 170);
}

function relativeDays(row: OpportunityRow): string {
  const days = ageDays(row);
  if (days === 0) return 'today';
  if (days === 1) return '1 day ago';
  return `${days} days ago`;
}

function dedupeKey(row: OpportunityRow): string {
  if (row.external_id) return `${row.source}:${row.external_id}`.toLowerCase();
  if (row.url) {
    return `url:${row.url.toLowerCase().replace(/https?:\/\//, '').replace(/[?#].*$/, '').replace(/\/$/, '')}`;
  }
  return `${row.company}|${row.title}|${row.location ?? ''}`.toLowerCase().replace(/\s+/g, ' ').trim();
}

export function OpportunitiesPage() {
  const org = useCurrentOrg();
  const { orgs } = useAuth();
  const { profile } = useActiveCareerProfile(org.id);
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const [scope, setScope] = useState<ScopeMode>(() => {
    try {
      return localStorage.getItem('workos.opportunities.scope') === 'current' ? 'current' : 'all';
    } catch {
      return 'all';
    }
  });
  const [viewMode, setViewMode] = useState<ViewMode>(() => {
    try {
      return localStorage.getItem('workos.opportunities.view') === 'board' ? 'board' : 'list';
    } catch {
      return 'list';
    }
  });
  const [search, setSearch] = useState('');
  const [direction, setDirection] = useState('all');
  const [source, setSource] = useState('all');
  const [status, setStatus] = useState<'all' | OpportunityRow['status']>('all');
  const [fitFilter, setFitFilter] = useState('all');
  const [seniorityFilter, setSeniorityFilter] = useState('all');
  const [sortBy, setSortBy] = useState('match');
  const [showArchived, setShowArchived] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const orgMap = useMemo(() => new Map(orgs.map((entry) => [entry.id, entry])), [orgs]);
  const scopeOrgs = useMemo(() => (scope === 'all' ? orgs : [org]), [scope, orgs, org]);
  const orgIds = useMemo(() => scopeOrgs.map((entry) => entry.id), [scopeOrgs]);
  const orgIdsKey = orgIds.join(',');

  const opportunitiesQuery = useQuery({
    queryKey: ['opportunities', scope, orgIdsKey, scope === 'current' ? profile?.id ?? 'none' : 'all'],
    enabled: orgIds.length > 0 && (scope === 'all' || Boolean(profile)),
    queryFn: async () => {
      let query = getSupabase()
        .schema('workos').from('opportunities')
        .select('*')
        .in('org_id', orgIds)
        .order('fit_score', { ascending: false })
        .limit(1000);

      if (scope === 'current' && profile) {
        query = query.eq('career_profile_id', profile.id);
      }

      const { data, error } = await query;
      if (error) throw error;
      return data ?? [];
    },
  });

  const runsQuery = useQuery({
    queryKey: ['source-health', scope, orgIdsKey],
    enabled: orgIds.length > 0,
    queryFn: async () => {
      const { data, error } = await getSupabase()
        .schema('workos').from('scrape_runs')
        .select('id,status,stats,created_at,error')
        .in('org_id', orgIds)
        .order('created_at', { ascending: false })
        .limit(24);
      if (error) throw error;
      return data ?? [];
    },
  });

  useEffect(() => {
    const channels = orgIds.map((orgId) =>
      getSupabase()
        .channel(`opportunities-${orgId}`)
        .on(
          'postgres_changes',
          { event: '*', schema: 'workos', table: 'opportunities', filter: `org_id=eq.${orgId}` },
          () => {
            void queryClient.invalidateQueries({ queryKey: ['opportunities'] });
          },
        )
        .subscribe(),
    );

    return () => {
      for (const channel of channels) void getSupabase().removeChannel(channel);
    };
  }, [orgIdsKey, queryClient]);

  const opportunities = useMemo(() => {
    const rows = opportunitiesQuery.data ?? [];
    if (scope !== 'all') return rows;

    const byKey = new Map<string, OpportunityRow>();
    const rank = (row: OpportunityRow) =>
      row.org_id === org.id ? 0 : orgMap.get(row.org_id)?.slug === 'household' ? 1 : 2;

    for (const row of rows) {
      const key = dedupeKey(row);
      const current = byKey.get(key);
      if (!current) {
        byKey.set(key, row);
        continue;
      }
      const rowRank = rank(row);
      const currentRank = rank(current);
      if (
        rowRank < currentRank ||
        (rowRank === currentRank && (row.fit_score ?? -1) > (current.fit_score ?? -1))
      ) {
        byKey.set(key, row);
      }
    }

    return [...byKey.values()];
  }, [opportunitiesQuery.data, scope, org.id, orgMap]);

  const directions = useMemo(
    () => [...new Set(opportunities.map((row) => row.direction).filter((value): value is string => Boolean(value)))].sort(),
    [opportunities],
  );
  const sources = useMemo(
    () => [...new Set(opportunities.map((row) => row.source).filter(Boolean))].sort(),
    [opportunities],
  );
  const seniorities = useMemo(
    () => [...new Set(opportunities.map((row) => row.seniority ?? 'unspecified'))].sort(),
    [opportunities],
  );

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return opportunities.filter((row) => {
      if (!showArchived && row.status === 'archived') return false;
      if (status !== 'all' && row.status !== status) return false;
      if (direction !== 'all' && row.direction !== direction) return false;
      if (source !== 'all' && row.source !== source) return false;
      if (seniorityFilter !== 'all' && (row.seniority ?? 'unspecified') !== seniorityFilter) return false;
      if (fitFilter === '75+' && (row.fit_score == null || row.fit_score < 75)) return false;
      if (fitFilter === '50+' && (row.fit_score == null || row.fit_score < 50)) return false;
      if (fitFilter === 'unscored' && row.fit_score != null) return false;
      if (query) {
        const haystack = `${row.title} ${row.company} ${row.location ?? ''} ${row.source} ${row.direction ?? ''} ${row.description ?? ''}`.toLowerCase();
        if (!haystack.includes(query)) return false;
      }
      return true;
    });
  }, [opportunities, search, direction, source, status, seniorityFilter, fitFilter, showArchived]);

  const sorted = useMemo(() => {
    return [...filtered].sort((a, b) => {
      if (sortBy === 'newest') {
        return new Date(b.date_posted ?? b.discovered_at).getTime() - new Date(a.date_posted ?? a.discovered_at).getTime();
      }
      if (sortBy === 'salary') {
        const aHas = Boolean(a.salary_min || a.salary_max);
        const bHas = Boolean(b.salary_min || b.salary_max);
        if (aHas !== bHas) return bHas ? 1 : -1;
        return (b.fit_score ?? 0) - (a.fit_score ?? 0);
      }
      if (sortBy === 'company') return a.company.localeCompare(b.company);
      return (b.fit_score ?? -1) - (a.fit_score ?? -1);
    });
  }, [filtered, sortBy]);

  const statusMutation = useMutation({
    mutationFn: async ({
      id,
      orgId,
      nextStatus,
    }: {
      id: string;
      orgId: string;
      nextStatus: OpportunityRow['status'];
    }) => {
      const { error } = await getSupabase()
        .schema('workos').from('opportunities')
        .update({ status: nextStatus })
        .eq('id', id)
        .eq('org_id', orgId);
      if (error) throw error;
    },
    onSuccess: async () => {
      setActionError(null);
      await queryClient.invalidateQueries({ queryKey: ['opportunities'] });
    },
    onError: (error) =>
      setActionError(error instanceof Error ? error.message : 'Could not update opportunity'),
  });

  const setScopeMode = (mode: ScopeMode) => {
    setScope(mode);
    try {
      localStorage.setItem('workos.opportunities.scope', mode);
    } catch {
      // ignore
    }
  };

  const setView = (mode: ViewMode) => {
    setViewMode(mode);
    try {
      localStorage.setItem('workos.opportunities.view', mode);
    } catch {
      // ignore
    }
  };

  const resetFilters = () => {
    setSearch('');
    setDirection('all');
    setSource('all');
    setStatus('all');
    setFitFilter('all');
    setSeniorityFilter('all');
    setShowArchived(false);
  };

  const sourceHealth = useMemo(() => {
    const map = new Map<
      string,
      { ok: number; failed: number; lastFetched: number; lastError?: string; lastRunAt: string }
    >();

    for (const run of runsQuery.data ?? []) {
      const stats = run.stats && typeof run.stats === 'object' && !Array.isArray(run.stats)
        ? (run.stats as Record<string, unknown>)
        : {};
      const sourceStats = stats.sources && typeof stats.sources === 'object' && !Array.isArray(stats.sources)
        ? (stats.sources as Record<string, { status?: string; fetched?: number; error?: string }>)
        : {};
      for (const [name, entry] of Object.entries(sourceStats)) {
        const current = map.get(name) ?? { ok: 0, failed: 0, lastFetched: 0, lastRunAt: run.created_at };
        if (entry.status === 'succeeded') current.ok += 1;
        if (entry.status === 'failed') {
          current.failed += 1;
          if (entry.error) current.lastError = entry.error;
        }
        current.lastFetched += entry.fetched ?? 0;
        if (!current.lastRunAt || run.created_at > current.lastRunAt) current.lastRunAt = run.created_at;
        map.set(name, current);
      }
    }
    return [...map.entries()];
  }, [runsQuery.data]);

  const columns = showArchived ? COLUMNS : COLUMNS.filter((column) => column.key !== 'archived');
  const activeFilterCount = [direction, source, status, fitFilter, seniorityFilter].filter((value) => value !== 'all').length + (showArchived ? 1 : 0) + (search ? 1 : 0);

  return (
    <PageContainer>
      <PageHeader
        title="Opportunities"
        description={
          scope === 'all'
            ? 'Jobs across every workspace you belong to, with source, score, and evidence intact.'
            : 'Jobs in the current workspace, with source, score, and evidence intact.'
        }
        meta={<Badge tone="info">{opportunities.length} listings</Badge>}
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
                void queryClient.invalidateQueries({ queryKey: ['opportunities'] });
                void queryClient.invalidateQueries({ queryKey: ['source-health'] });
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
                {health.lastError ? <div className="mt-1 line-clamp-2 text-danger">{health.lastError}</div> : null}
              </div>
            ))}
          </div>
        </details>
      ) : null}

      <Card className="space-y-3 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" aria-hidden />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search title, company, location, source, or description"
              className="pl-8"
            />
          </div>

          <div className="flex items-center gap-1 rounded-input border border-border bg-surface-2 p-0.5">
            <Button
              variant={scope === 'all' ? 'secondary' : 'ghost'}
              size="sm"
              onClick={() => setScopeMode('all')}
            >
              All workspaces
            </Button>
            <Button
              variant={scope === 'current' ? 'secondary' : 'ghost'}
              size="sm"
              onClick={() => setScopeMode('current')}
            >
              Current
            </Button>
          </div>

          <div className="flex items-center gap-1 rounded-input border border-border bg-surface-2 p-0.5">
            <Button
              variant={viewMode === 'list' ? 'secondary' : 'ghost'}
              size="sm"
              onClick={() => setView('list')}
              aria-label="List view"
            >
              <List className="h-3.5 w-3.5" /> List
            </Button>
            <Button
              variant={viewMode === 'board' ? 'secondary' : 'ghost'}
              size="sm"
              onClick={() => setView('board')}
              aria-label="Board view"
            >
              <LayoutGrid className="h-3.5 w-3.5" /> Board
            </Button>
          </div>

          <Button
            variant={showArchived ? 'secondary' : 'ghost'}
            size="sm"
            onClick={() => setShowArchived((current) => !current)}
          >
            Archived
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select value={direction} onChange={(event) => setDirection(event.target.value)} className="w-auto">
            <option value="all">All directions</option>
            {directions.map((value) => (
              <option key={value} value={value}>{value.replace(/_/g, ' ')}</option>
            ))}
          </Select>

          <Select value={source} onChange={(event) => setSource(event.target.value)} className="w-auto">
            <option value="all">All sources</option>
            {sources.map((value) => <option key={value} value={value}>{value}</option>)}
          </Select>

          <Select value={status} onChange={(event) => setStatus(event.target.value as typeof status)} className="w-auto">
            <option value="all">All stages</option>
            {COLUMNS.map((column) => <option key={column.key} value={column.key}>{column.label}</option>)}
          </Select>

          <Select value={fitFilter} onChange={(event) => setFitFilter(event.target.value)} className="w-auto">
            <option value="all">All fit scores</option>
            <option value="75+">75+ strong match</option>
            <option value="50+">50+ viable match</option>
            <option value="unscored">Unscored</option>
          </Select>

          <Select value={seniorityFilter} onChange={(event) => setSeniorityFilter(event.target.value)} className="w-auto">
            <option value="all">All seniorities</option>
            {seniorities.map((value) => <option key={value} value={value}>{value}</option>)}
          </Select>

          <Select value={sortBy} onChange={(event) => setSortBy(event.target.value)} className="w-auto">
            <option value="match">Best match</option>
            <option value="newest">Newest first</option>
            <option value="salary">Compensation</option>
            <option value="company">Company A–Z</option>
          </Select>

          <span className="text-xs text-muted">{sorted.length} of {opportunities.length}</span>
          {scope === 'all' ? (
            <span className="text-[11px] text-muted">Duplicates across workspaces are collapsed; current workspace wins.</span>
          ) : null}
          {activeFilterCount > 0 ? (
            <Button variant="ghost" size="sm" onClick={resetFilters}>Reset filters</Button>
          ) : null}
        </div>
      </Card>

      {actionError ? <InlineAlert tone="danger" title="Could not update">{actionError}</InlineAlert> : null}

      {opportunitiesQuery.isLoading ? (
        <div className="space-y-2">
          <Skeleton className="h-20" />
          <Skeleton className="h-20" />
          <Skeleton className="h-20" />
        </div>
      ) : opportunitiesQuery.isError ? (
        <InlineAlert tone="danger" title="Could not load opportunities">
          {opportunitiesQuery.error instanceof Error ? opportunitiesQuery.error.message : 'Unknown error'}
        </InlineAlert>
      ) : opportunities.length === 0 ? (
        <EmptyState
          icon={Briefcase}
          title="No opportunities yet"
          description="Run a sync or individual search profile to fill this view. Only jobs that pass your filters are stored."
          action={<Button asChild variant="primary"><Link to={`/${org.slug}/sync`}>Open Sync</Link></Button>}
        />
      ) : sorted.length === 0 ? (
        <EmptyState
          icon={Search}
          title="No matches"
          description="No opportunities match the current filters. Try resetting them or broadening the search."
          action={<Button variant="secondary" onClick={resetFilters}>Reset filters</Button>}
        />
      ) : viewMode === 'list' ? (
        <Card className="overflow-hidden p-0">
          <div className="divide-y divide-border">
            {sorted.map((row) => {
              const { evidence } = explanationOf(row);
              const snippetText = snippet(row);
              const terms = evidence.map((item) => item.term).filter(Boolean).slice(0, 4);
              return (
                <div
                  key={row.id}
                  className="flex cursor-pointer items-start gap-3 p-3.5 transition-colors hover:bg-surface-2/50 sm:px-4"
                  onClick={() => navigate(`/${orgMap.get(row.org_id)?.slug ?? org.slug}/opportunities/${row.id}`)}
                >
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-surface-2 text-xs font-bold">
                    {row.company.slice(0, 2).toUpperCase()}
                  </div>

                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-semibold leading-snug text-fg">{row.title}</h3>
                      <span className="text-xs text-muted">at <span className="font-medium text-fg">{row.company}</span></span>
                      <Badge tone="neutral">{row.source}</Badge>
                      {scope === 'all' ? (
                        <Badge tone="info">{orgMap.get(row.org_id)?.name ?? 'Workspace'}</Badge>
                      ) : null}
                      <span className="text-[10px] text-muted">{relativeDays(row)}</span>
                    </div>

                    {snippetText ? <p className="line-clamp-1 text-xs text-muted">{snippetText}</p> : null}

                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge tone={statusTone(row.status)}>{row.status}</Badge>
                      {row.direction ? <Badge tone="info">{row.direction.replace(/_/g, ' ')}</Badge> : null}
                      {row.seniority && row.seniority !== 'unspecified' ? <Badge tone="neutral">{row.seniority}</Badge> : null}
                      {row.geo_eligibility ? <Badge tone="neutral">{row.geo_eligibility}</Badge> : null}
                      {row.location ? (
                        <span className="inline-flex items-center gap-1 text-[10px] text-muted">
                          <MapPin className="h-3 w-3" aria-hidden />
                          {row.location}
                        </span>
                      ) : null}
                      {salary(row) ? <span className="text-[10px] font-medium text-ok">{salary(row)}</span> : null}
                      {terms.map((term) => (
                        <span key={term} className="rounded-full border border-border bg-surface-2 px-2 py-0.5 text-[10px] text-muted">
                          #{term}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2" onClick={(event) => event.stopPropagation()}>
                    <Badge tone={scoreTone(row.fit_score)}>{row.fit_score ?? '—'}</Badge>
                    <Select
                      value={row.status}
                      onChange={(event) =>
                        statusMutation.mutate({
                          id: row.id,
                          orgId: row.org_id,
                          nextStatus: event.target.value as OpportunityRow['status'],
                        })
                      }
                      className="w-auto"
                      aria-label={`Status for ${row.title}`}
                    >
                      {COLUMNS.map((column) => <option key={column.key} value={column.key}>{column.label}</option>)}
                    </Select>
                    {row.url ? (
                      <Button asChild variant="ghost" size="sm" aria-label="Open listing">
                        <a href={row.url} target="_blank" rel="noreferrer">
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </a>
                      </Button>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      ) : (
        <div className="flex gap-3 overflow-x-auto pb-2">
          {columns.map((column) => {
            const rows = sorted.filter((row) => row.status === column.key);
            return (
              <div key={column.key} className="min-w-[260px] flex-1 rounded-card border border-border bg-surface/40 p-2">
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
                          onClick={() => navigate(`/${orgMap.get(row.org_id)?.slug ?? org.slug}/opportunities/${row.id}`)}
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
                            {scope === 'all' ? (
                              <Badge tone="info">{orgMap.get(row.org_id)?.name ?? 'Workspace'}</Badge>
                            ) : null}
                            {row.direction ? <Badge tone="info">{row.direction.replace(/_/g, ' ')}</Badge> : null}
                            {row.seniority && row.seniority !== 'unspecified' ? <Badge tone="neutral">{row.seniority}</Badge> : null}
                            <span className="text-[10px] text-muted">{relativeDays(row)}</span>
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
    </PageContainer>
  );
}
