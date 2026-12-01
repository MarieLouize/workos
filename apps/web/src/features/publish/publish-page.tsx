import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CalendarDays,
  CheckCircle2,
  Clock,
  Link2,
  Megaphone,
  MessageSquare,
  Plus,
  Send,
  Sparkles,
  Target,
} from 'lucide-react';
import type { ContentPieceRow, Json, PostMetricRow, SignalRow } from '@workos/db';
import { contentPreview, type ContentMetric } from '@workos/core';
import { useCurrentOrg } from '@/app/use-current-org';
import { useActiveCareerProfile } from '@/app/career-profile';
import { useAuth } from '@/app/auth';
import { getSupabase } from '@/lib/supabase/client';
import { apiFetch } from '@/lib/api/client';
import { PageContainer } from '@/app/app-shell';
import { PageHeader } from '@/components/ui/page-header';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select } from '@/components/ui/select';
import { EmptyState } from '@/components/ui/empty-state';
import { InlineAlert } from '@/components/ui/inline-alert';
import { Skeleton } from '@/components/ui/skeleton';
import { Dialog, DialogContent, DialogFooter, DialogHeader } from '@/components/ui/dialog';
import { cn } from '@/lib/cn';

const PLATFORMS = ['linkedin', 'x', 'instagram', 'threads', 'blog', 'other'] as const;
const FORMATS = ['single', 'thread', 'card', 'reply', 'article'] as const;
const METRICS: ContentMetric[] = ['impressions', 'likes', 'comments', 'saves', 'clicks', 'replies'];

const COLUMNS: Array<{ key: ContentPieceRow['status']; label: string; tone: 'info' | 'success' | 'warning' | 'danger' | 'neutral' }> = [
  { key: 'draft', label: 'Draft', tone: 'info' },
  { key: 'needs_review', label: 'Needs review', tone: 'warning' },
  { key: 'approved', label: 'Approved', tone: 'success' },
  { key: 'scheduled', label: 'Scheduled', tone: 'info' },
  { key: 'posted', label: 'Posted', tone: 'success' },
  { key: 'measured', label: 'Measured', tone: 'neutral' },
];

function statusTone(status: string): 'success' | 'warning' | 'danger' | 'info' | 'neutral' {
  if (status === 'approved' || status === 'posted') return 'success';
  if (status === 'scheduled' || status === 'draft') return 'info';
  if (status === 'needs_review') return 'warning';
  if (status === 'rejected') return 'danger';
  return 'neutral';
}

function expectedOf(piece: ContentPieceRow): { angle?: string; metric?: string; target?: number } {
  const value = piece.expected_outcome;
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const record = value as Record<string, unknown>;
  return {
    angle: typeof record.angle === 'string' ? record.angle : undefined,
    metric: typeof record.metric === 'string' ? record.metric : undefined,
    target: typeof record.target === 'number' ? record.target : undefined,
  };
}

function ContentDetail({
  piece,
  facts,
  metrics,
  orgId,
  onClose,
  onChanged,
}: {
  piece: ContentPieceRow;
  facts: Array<{ id: string; key: string; verified: boolean }>;
  metrics: Record<string, number>;
  orgId: string;
  onClose: () => void;
  onChanged: () => Promise<void>;
}) {
  const expected = expectedOf(piece);
  const [body, setBody] = useState(piece.body);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [postedUrl, setPostedUrl] = useState('');
  const [schedule, setSchedule] = useState(piece.scheduled_for?.slice(0, 16) ?? '');
  const [metricValues, setMetricValues] = useState<Record<string, string>>(
    Object.fromEntries(METRICS.map((metric) => [metric, metrics[metric]?.toString() ?? ''])),
  );

  const cited = piece.fact_ids
    .map((id) => facts.find((fact) => fact.id === id))
    .filter((fact): fact is { id: string; key: string; verified: boolean } => Boolean(fact));

  const act = async (name: string, action: () => Promise<unknown>, message: string) => {
    setBusy(name);
    setError(null);
    setSuccess(null);
    try {
      await action();
      await onChanged();
      setSuccess(message);
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : 'Action failed');
    } finally {
      setBusy(null);
    }
  };

  const saveBody = () =>
    act(
      'save',
      () =>
        apiFetch(
          `/v1/orgs/${orgId}/content/${piece.id}`,
          { method: 'PATCH', body: JSON.stringify({ body }) },
          orgId,
        ),
      'Saved. Approval was reset.',
    );

  const approve = () =>
    act(
      'approve',
      () => apiFetch(`/v1/orgs/${orgId}/content/${piece.id}/approve`, { method: 'POST' }, orgId),
      'Approved.',
    );

  const schedulePiece = () =>
    act(
      'schedule',
      () =>
        apiFetch(
          `/v1/orgs/${orgId}/content/${piece.id}`,
          { method: 'PATCH', body: JSON.stringify({ scheduledFor: schedule ? new Date(schedule).toISOString() : null }) },
          orgId,
        ),
      schedule ? 'Scheduled.' : 'Schedule cleared.',
    );

  const markPosted = () =>
    act(
      'posted',
      () =>
        apiFetch(
          `/v1/orgs/${orgId}/content/${piece.id}/posted`,
          { method: 'POST', body: JSON.stringify({ url: postedUrl }) },
          orgId,
        ),
      'Marked posted.',
    );

  const captureMetrics = () => {
    const payload = Object.fromEntries(
      Object.entries(metricValues)
        .filter(([, value]) => value !== '')
        .map(([metric, value]) => [metric, Number(value)]),
    );
    return act(
      'metrics',
      () =>
        apiFetch(
          `/v1/orgs/${orgId}/content/${piece.id}/metrics`,
          { method: 'POST', body: JSON.stringify({ metrics: payload }) },
          orgId,
        ),
      'Metrics captured.',
    );
  };

  return (
    <DialogContent size="lg">
      <DialogHeader
        title={expected.angle ?? contentPreview(piece.body)}
        description={`${piece.platform} · ${piece.format} · ${piece.status.replace('_', ' ')}`}
      />
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={statusTone(piece.status)}>{piece.status.replace('_', ' ')}</Badge>
        {expected.metric && expected.target ? (
          <Badge tone="info">
            <Target className="h-3 w-3" aria-hidden />
            {expected.metric} ≥ {expected.target}
          </Badge>
        ) : null}
        {piece.posted_url ? (
          <a href={piece.posted_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[11px] underline">
            <Link2 className="h-3 w-3" aria-hidden /> Posted link
          </a>
        ) : null}
      </div>

      {error ? (
        <InlineAlert tone="danger" title="Content action failed" className="mt-3">
          {error}
        </InlineAlert>
      ) : null}
      {success ? (
        <InlineAlert tone="success" title="Updated" className="mt-3">
          {success}
        </InlineAlert>
      ) : null}

      <div className="mt-4 space-y-3">
        <FormField label="Body" htmlFor="content-body" hint="Editing resets approval and status to draft.">
          <Textarea
            id="content-body"
            value={body}
            onChange={(event) => setBody(event.target.value)}
            rows={10}
            disabled={piece.status === 'posted' || piece.status === 'measured'}
          />
        </FormField>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" onClick={() => void saveBody()} loading={busy === 'save'} disabled={body === piece.body || piece.status === 'posted' || piece.status === 'measured'}>
            Save body
          </Button>
          <Button variant="primary" size="sm" onClick={() => void approve()} loading={busy === 'approve'} disabled={piece.status === 'approved' || piece.status === 'posted' || piece.status === 'measured'}>
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
            Approve
          </Button>
        </div>

        <div className="rounded-card border border-border p-3">
          <div className="flex items-center gap-2 text-xs font-medium">
            <Clock className="h-3.5 w-3.5 text-accent" aria-hidden />
            Schedule
          </div>
          <div className="mt-2 flex flex-wrap items-end gap-2">
            <Input type="datetime-local" value={schedule} onChange={(event) => setSchedule(event.target.value)} className="w-auto" />
            <Button variant="secondary" size="sm" onClick={() => void schedulePiece()} loading={busy === 'schedule'}>
              {schedule ? 'Set schedule' : 'Clear schedule'}
            </Button>
          </div>
        </div>

        <div className="rounded-card border border-border p-3">
          <div className="flex items-center gap-2 text-xs font-medium">
            <Send className="h-3.5 w-3.5 text-accent" aria-hidden />
            Mark posted
          </div>
          <div className="mt-2 flex flex-wrap items-end gap-2">
            <Input value={postedUrl} onChange={(event) => setPostedUrl(event.target.value)} placeholder="https://…" className="min-w-[220px] flex-1" />
            <Button variant="secondary" size="sm" onClick={() => void markPosted()} loading={busy === 'posted'} disabled={!postedUrl || (piece.status !== 'approved' && piece.status !== 'scheduled')}>
              Mark posted
            </Button>
          </div>
        </div>

        <div className="rounded-card border border-border p-3">
          <div className="flex items-center gap-2 text-xs font-medium">
            <MessageSquare className="h-3.5 w-3.5 text-accent" aria-hidden />
            Metrics
          </div>
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {METRICS.map((metric) => (
              <FormField key={metric} label={metric} htmlFor={`metric-${metric}`}>
                <Input
                  id={`metric-${metric}`}
                  type="number"
                  min={0}
                  value={metricValues[metric] ?? ''}
                  onChange={(event) => setMetricValues((current) => ({ ...current, [metric]: event.target.value }))}
                />
              </FormField>
            ))}
          </div>
          <Button variant="secondary" size="sm" className="mt-2" onClick={() => void captureMetrics()} loading={busy === 'metrics'} disabled={piece.status !== 'posted' && piece.status !== 'measured'}>
            Capture metrics
          </Button>
        </div>

        <div>
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted">Citations</h3>
          <div className="mt-1.5 flex flex-wrap gap-1">
            {cited.length > 0 ? (
              cited.map((fact) => (
                <span key={fact.id} className="rounded-full border border-accent/30 bg-accent/10 px-2 py-0.5 text-[10px]">
                  {fact.verified ? '✓' : '!'} {fact.key}
                </span>
              ))
            ) : (
              <span className="text-[11px] text-danger">No known citations</span>
            )}
          </div>
        </div>

        <div className="text-[10px] text-muted">
          Model: {piece.model ?? 'deterministic'} · Prompt: {piece.prompt_version ?? 'n/a'}
        </div>
      </div>

      <DialogFooter>
        <Button variant="ghost" onClick={onClose}>Close</Button>
      </DialogFooter>
    </DialogContent>
  );
}

export function PublishPage() {
  const org = useCurrentOrg();
  const { profile, loading: profileLoading } = useActiveCareerProfile(org.id);
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<'queue' | 'signals' | 'calendar'>('queue');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [topic, setTopic] = useState('');
  const [platform, setPlatform] = useState<(typeof PLATFORMS)[number]>('linkedin');
  const [format, setFormat] = useState<(typeof FORMATS)[number]>('single');
  const [signalId, setSignalId] = useState('');
  const [drafting, setDrafting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [signalTitle, setSignalTitle] = useState('');
  const [signalUrl, setSignalUrl] = useState('');
  const [signalBody, setSignalBody] = useState('');
  const [signalBusy, setSignalBusy] = useState(false);

  const contentQuery = useQuery({
    queryKey: ['content', org.id, profile?.id],
    enabled: Boolean(profile),
    queryFn: async () => {
      const { data, error: queryError } = await getSupabase()
        .schema('workos').from('content_pieces')
        .select('*')
        .eq('org_id', org.id)
        .eq('career_profile_id', profile!.id)
        .order('created_at', { ascending: false })
        .limit(200);
      if (queryError) throw queryError;
      return data ?? [];
    },
  });

  const signalsQuery = useQuery({
    queryKey: ['signals', org.id, profile?.id],
    enabled: Boolean(profile),
    queryFn: async () => {
      const { data, error: queryError } = await getSupabase()
        .schema('workos').from('signals')
        .select('*')
        .eq('org_id', org.id)
        .eq('career_profile_id', profile!.id)
        .order('captured_at', { ascending: false })
        .limit(100);
      if (queryError) throw queryError;
      return data ?? [];
    },
  });

  const metricsQuery = useQuery({
    queryKey: ['post-metrics', org.id],
    queryFn: async () => {
      const { data, error: queryError } = await getSupabase()
        .schema('workos').from('post_metrics')
        .select('*')
        .eq('org_id', org.id)
        .order('captured_at', { ascending: false })
        .limit(1000);
      if (queryError) throw queryError;
      return data ?? [];
    },
  });

  const factsQuery = useQuery({
    queryKey: ['publish-facts', org.id, profile?.id],
    enabled: Boolean(profile),
    queryFn: async () => {
      const { data, error: queryError } = await getSupabase()
        .schema('workos').from('context_facts')
        .select('id,key,verified')
        .eq('org_id', org.id)
        .eq('career_profile_id', profile!.id)
        .limit(300);
      if (queryError) throw queryError;
      return data ?? [];
    },
  });


  const latestMetrics = useMemo(() => {
    const map = new Map<string, Record<string, number>>();
    for (const row of metricsQuery.data ?? []) {
      const current = map.get(row.content_piece_id) ?? {};
      if (current[row.metric] === undefined) current[row.metric] = row.value;
      map.set(row.content_piece_id, current);
    }
    return map;
  }, [metricsQuery.data]);

  const pieces = contentQuery.data ?? [];
  const selected = pieces.find((piece) => piece.id === selectedId) ?? null;
  const signals = signalsQuery.data ?? [];

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: ['content', org.id] });
    await queryClient.invalidateQueries({ queryKey: ['signals', org.id] });
    await queryClient.invalidateQueries({ queryKey: ['post-metrics', org.id] });
  };

  const draft = async () => {
    setDrafting(true);
    setError(null);
    try {
      await apiFetch(
        `/v1/orgs/${org.id}/content/draft`,
        {
          method: 'POST',
          body: JSON.stringify({
            topic: topic.trim(),
            platform,
            format,
            ...(signalId ? { signalId } : {}),
            ...(profile ? { careerProfileId: profile.id } : {}),
          }),
        },
        org.id,
      );
      setTopic('');
      setSignalId('');
      await invalidate();
    } catch (draftError) {
      setError(draftError instanceof Error ? draftError.message : 'Could not draft content');
    } finally {
      setDrafting(false);
    }
  };

  const addSignal = async () => {
    if (!profile?.id || !user) return;
    setSignalBusy(true);
    setError(null);
    try {
      const { error: insertError } = await getSupabase().schema('workos').from('signals').insert({
        org_id: org.id,
        career_profile_id: profile.id,
        source: 'manual',
        title: signalTitle.trim(),
        url: signalUrl.trim() || null,
        body: signalBody.trim() || null,
        tags: [],
      });
      if (insertError) throw insertError;
      setSignalTitle('');
      setSignalUrl('');
      setSignalBody('');
      await invalidate();
    } catch (signalError) {
      setError(signalError instanceof Error ? signalError.message : 'Could not add signal');
    } finally {
      setSignalBusy(false);
    }
  };

  const scheduled = pieces
    .filter((piece) => piece.scheduled_for)
    .sort((a, b) => (a.scheduled_for ?? '').localeCompare(b.scheduled_for ?? ''));

  return (
    <PageContainer>
      <PageHeader
        title="Publish"
        description="Turn signals and proof into grounded posts, then approve, schedule, post, and measure."
        meta={<Badge tone="info">{pieces.length} pieces</Badge>}
        actions={
          <Button variant="primary" onClick={() => setTab('queue')}>
            <Sparkles className="h-4 w-4" aria-hidden />
            New draft
          </Button>
        }
      />

      <div className="flex flex-wrap gap-1 rounded-input border border-border bg-surface-2 p-1">
        {[
          ['queue', 'Queue', Megaphone],
          ['signals', 'Signals', Sparkles],
          ['calendar', 'Calendar', CalendarDays],
        ].map(([key, label, Icon]) => {
          const ItemIcon = Icon as typeof Megaphone;
          return (
            <button
              key={String(key)}
              type="button"
              onClick={() => setTab(key as typeof tab)}
              className={cn(
                'flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium',
                tab === key ? 'bg-surface text-fg' : 'text-muted hover:text-fg',
              )}
            >
              <ItemIcon className="h-3.5 w-3.5" aria-hidden />
              {String(label)}
            </button>
          );
        })}
      </div>

      {error ? (
        <InlineAlert tone="danger" title="Publish action failed">
          {error}
        </InlineAlert>
      ) : null}

      {tab === 'queue' ? (
        <>
          <Card className="p-4">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-accent" aria-hidden />
              <h2 className="text-sm font-semibold">Draft content</h2>
            </div>
            <div className="mt-3 grid gap-3 sm:grid-cols-[1.5fr_130px_130px_1.2fr_auto]">
              <FormField label="Topic" htmlFor="content-topic">
                <Input
                  id="content-topic"
                  value={topic}
                  onChange={(event) => setTopic(event.target.value)}
                  placeholder="e.g. onboarding is a support problem"
                />
              </FormField>
              <FormField label="Platform" htmlFor="content-platform">
                <Select id="content-platform" value={platform} onChange={(event) => setPlatform(event.target.value as typeof platform)}>
                  {PLATFORMS.map((value) => <option key={value} value={value}>{value}</option>)}
                </Select>
              </FormField>
              <FormField label="Format" htmlFor="content-format">
                <Select id="content-format" value={format} onChange={(event) => setFormat(event.target.value as typeof format)}>
                  {FORMATS.map((value) => <option key={value} value={value}>{value}</option>)}
                </Select>
              </FormField>
              <FormField label="Signal (optional)" htmlFor="content-signal">
                <Select
                  id="content-signal"
                  value={signalId}
                  onChange={(event) => {
                    setSignalId(event.target.value);
                    const signal = signals.find((row) => row.id === event.target.value);
                    if (signal && !topic.trim()) setTopic(signal.title);
                  }}
                >
                  <option value="">None</option>
                  {signals.map((signal) => (
                    <option key={signal.id} value={signal.id}>{signal.title}</option>
                  ))}
                </Select>
              </FormField>
              <Button
                variant="primary"
                className="self-end"
                onClick={() => void draft()}
                loading={drafting}
                disabled={!topic.trim() || profileLoading || !profile}
              >
                <Sparkles className="h-4 w-4" aria-hidden />
                Draft
              </Button>
            </div>
            <p className="mt-2 text-[11px] text-muted">
              Drafting uses the first career profile's context facts and voice samples. Counts against monthly generations.
            </p>
          </Card>

          {contentQuery.isLoading ? (
            <Skeleton className="h-64" />
          ) : pieces.length === 0 ? (
            <EmptyState
              icon={Megaphone}
              title="No content yet"
              description="Draft from a topic or capture a signal first. Every draft cites context facts."
              action={<Button variant="secondary" onClick={() => setTab('signals')}>Capture a signal</Button>}
            />
          ) : (
            <div className="flex gap-3 overflow-x-auto pb-2">
              {COLUMNS.map((column) => {
                const rows = pieces.filter((piece) => piece.status === column.key);
                return (
                  <div key={column.key} className="min-w-[240px] flex-1 rounded-card border border-border bg-surface/40 p-2">
                    <div className="flex items-center justify-between px-1 py-1">
                      <Badge tone={column.tone}>{column.label}</Badge>
                      <span className="text-[11px] text-muted">{rows.length}</span>
                    </div>
                    <div className="mt-1 space-y-2">
                      {rows.length === 0 ? (
                        <p className="rounded-card border border-dashed border-border p-3 text-center text-[11px] text-muted">Empty</p>
                      ) : (
                        rows.map((piece) => {
                          const expected = expectedOf(piece);
                          const actual = latestMetrics.get(piece.id) ?? {};
                          const met = expected.metric && expected.target ? (actual[expected.metric] ?? 0) >= expected.target : null;
                          return (
                            <button
                              key={piece.id}
                              type="button"
                              onClick={() => setSelectedId(piece.id)}
                              className="w-full rounded-card border border-border bg-surface p-3 text-left hover:border-accent/40"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <Badge tone="neutral">{piece.platform}</Badge>
                                <span className="text-[10px] text-muted">{piece.format}</span>
                              </div>
                              <p className="mt-1.5 line-clamp-3 text-xs">{contentPreview(piece.body, 120)}</p>
                              <div className="mt-2 flex items-center justify-between text-[10px] text-muted">
                                <span>{piece.fact_ids.length} cites</span>
                                {met === null ? <span>no target</span> : <span className={met ? 'text-success' : 'text-warning'}>{met ? 'target met' : 'below target'}</span>}
                              </div>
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
        </>
      ) : null}

      {tab === 'signals' ? (
        <div className="grid gap-4 lg:grid-cols-[0.9fr_1.1fr]">
          <Card className="p-4">
            <h2 className="text-sm font-semibold">Capture a signal</h2>
            <p className="mt-1 text-xs text-muted">Manual signals now; adapters can feed this later.</p>
            {!profile ? (
              <InlineAlert tone="warning" title="No career profile" className="mt-3">
                Create a career profile before capturing signals.
              </InlineAlert>
            ) : null}
            <div className="mt-3 space-y-3">
              <FormField label="Title" htmlFor="signal-title" required>
                <Input id="signal-title" value={signalTitle} onChange={(event) => setSignalTitle(event.target.value)} />
              </FormField>
              <FormField label="URL" htmlFor="signal-url">
                <Input id="signal-url" value={signalUrl} onChange={(event) => setSignalUrl(event.target.value)} placeholder="https://…" />
              </FormField>
              <FormField label="Context" htmlFor="signal-body">
                <Textarea id="signal-body" value={signalBody} onChange={(event) => setSignalBody(event.target.value)} rows={5} />
              </FormField>
              <Button variant="secondary" onClick={() => void addSignal()} loading={signalBusy} disabled={!signalTitle.trim() || !profile}>
                <Plus className="h-4 w-4" aria-hidden />
                Add signal
              </Button>
            </div>
          </Card>

          <div className="space-y-2">
            {signalsQuery.isLoading ? <Skeleton className="h-40" /> : signals.length === 0 ? (
              <EmptyState icon={Sparkles} title="No signals yet" description="Capture a trend, a conversation, or a proof moment." />
            ) : (
              signals.map((signal: SignalRow) => (
                <Card key={signal.id} className="p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone={signal.status === 'used' ? 'neutral' : 'info'}>{signal.status}</Badge>
                        <span className="text-sm font-medium">{signal.title}</span>
                      </div>
                      {signal.body ? <p className="mt-1 line-clamp-3 text-xs text-muted">{signal.body}</p> : null}
                      <div className="mt-1 text-[10px] text-muted">{signal.source} · {new Date(signal.captured_at).toLocaleDateString()}</div>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setSignalId(signal.id);
                        setTopic(signal.title);
                        setTab('queue');
                      }}
                    >
                      Draft
                    </Button>
                  </div>
                </Card>
              ))
            )}
          </div>
        </div>
      ) : null}

      {tab === 'calendar' ? (
        <Card className="p-4">
          <div className="flex items-center gap-2">
            <CalendarDays className="h-4 w-4 text-accent" aria-hidden />
            <h2 className="text-sm font-semibold">Scheduled</h2>
          </div>
          {scheduled.length === 0 ? (
            <p className="mt-3 rounded-card border border-dashed border-border p-6 text-center text-sm text-muted">
              Nothing scheduled. Approve a draft, then set a date.
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-border">
              {scheduled.map((piece) => (
                <li key={piece.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <div className="truncate text-sm">{contentPreview(piece.body, 100)}</div>
                    <div className="text-[11px] text-muted">{piece.platform} · {piece.format}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge tone={statusTone(piece.status)}>{piece.status}</Badge>
                    <span className="text-[11px] text-muted">{new Date(piece.scheduled_for!).toLocaleString()}</span>
                    <Button variant="ghost" size="sm" onClick={() => setSelectedId(piece.id)}>Open</Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      ) : null}

      <Dialog open={Boolean(selected)} onOpenChange={(open) => { if (!open) setSelectedId(null); }}>
        {selected ? (
          <ContentDetail
            key={selected.id}
            piece={selected}
            facts={factsQuery.data ?? []}
            metrics={latestMetrics.get(selected.id) ?? {}}
            orgId={org.id}
            onClose={() => setSelectedId(null)}
            onChanged={async () => {
              await invalidate();
              await queryClient.invalidateQueries({ queryKey: ['publish-facts', org.id] });
            }}
          />
        ) : null}
      </Dialog>
    </PageContainer>
  );
}
