import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowUpRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  MapPin,
  Search,
  XCircle,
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
import { FormField } from '@/components/ui/form-field';
import { Textarea } from '@/components/ui/textarea';
import { Select } from '@/components/ui/select';
import { EmptyState } from '@/components/ui/empty-state';
import { InlineAlert } from '@/components/ui/inline-alert';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import { ageDays, explanationOf, salary, scoreTone } from './opportunity-utils';

export function OpportunityDetailPage() {
  const org = useCurrentOrg();
  const { user } = useAuth();
  const { profile, loading: profileLoading } = useActiveCareerProfile(org.id);
  const { opportunityId } = useParams();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [notes, setNotes] = useState('');
  const [applicationStage, setApplicationStage] = useState('draft');
  const [applicationNotes, setApplicationNotes] = useState('');
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const opportunityQuery = useQuery({
    queryKey: ['opportunity', org.id, profile?.id, opportunityId],
    enabled: Boolean(profile && opportunityId),
    queryFn: async () => {
      const { data, error } = await getSupabase()
        .schema('workos')
        .from('opportunities')
        .select('*')
        .eq('id', opportunityId!)
        .eq('org_id', org.id)
        .eq('career_profile_id', profile!.id)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const navQuery = useQuery({
    queryKey: ['opportunity-nav', org.id, profile?.id],
    enabled: Boolean(profile),
    queryFn: async () => {
      const { data, error } = await getSupabase()
        .schema('workos')
        .from('opportunities')
        .select('id,title,company,fit_score,date_posted,discovered_at')
        .eq('org_id', org.id)
        .eq('career_profile_id', profile!.id)
        .neq('status', 'archived')
        .order('fit_score', { ascending: false })
        .limit(400);
      if (error) throw error;
      return data ?? [];
    },
  });

  const applicationQuery = useQuery({
    queryKey: ['application', org.id, opportunityId, user?.id],
    enabled: Boolean(opportunityId && user),
    queryFn: async () => {
      const { data, error } = await getSupabase()
        .schema('workos')
        .from('applications')
        .select('*')
        .eq('org_id', org.id)
        .eq('opportunity_id', opportunityId!)
        .eq('owner_user_id', user!.id)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  useEffect(() => {
    const opportunity = opportunityQuery.data;
    if (opportunity) setNotes(opportunity.notes ?? '');
    const application = applicationQuery.data;
    if (application) {
      setApplicationStage(application.stage);
      setApplicationNotes(application.notes ?? '');
    }
  }, [opportunityQuery.data, applicationQuery.data]);

  const notesMutation = useMutation({
    mutationFn: async () => {
      const { error } = await getSupabase()
        .schema('workos').from('opportunities')
        .update({ notes })
        .eq('id', opportunityId!)
        .eq('org_id', org.id);
      if (error) throw error;
    },
    onSuccess: async () => {
      setSaveError(null);
      setSaveMessage('Notes saved.');
      await queryClient.invalidateQueries({ queryKey: ['opportunity', org.id] });
    },
    onError: (error) => {
      setSaveMessage(null);
      setSaveError(error instanceof Error ? error.message : 'Could not save notes');
    },
  });

  const applicationMutation = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error('Not signed in');
      const existing = applicationQuery.data;
      const { error } = await getSupabase()
        .schema('workos').from('applications')
        .upsert({
          org_id: org.id,
          opportunity_id: opportunityId!,
          owner_user_id: user.id,
          stage: applicationStage as 'draft' | 'applied' | 'followed_up' | 'interviewing' | 'offer' | 'rejected' | 'withdrawn',
          notes: applicationNotes || null,
          applied_at:
            applicationStage !== 'draft'
              ? existing?.applied_at ?? new Date().toISOString()
              : null,
        }, { onConflict: 'org_id,opportunity_id,owner_user_id' });
      if (error) throw error;
    },
    onSuccess: async () => {
      setSaveError(null);
      setSaveMessage('Application saved.');
      await queryClient.invalidateQueries({ queryKey: ['application', org.id, opportunityId, user?.id] });
    },
    onError: (error) => {
      setSaveMessage(null);
      setSaveError(error instanceof Error ? error.message : 'Could not save application');
    },
  });

  const statusMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: OpportunityRow['status'] }) => {
      const { error } = await getSupabase()
        .schema('workos')
        .from('opportunities')
        .update({ status })
        .eq('id', id)
        .eq('org_id', org.id);
      if (error) throw error;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['opportunities', org.id] });
      await queryClient.invalidateQueries({ queryKey: ['opportunity', org.id] });
    },
  });

  if (profileLoading || opportunityQuery.isLoading) {
    return (
      <PageContainer>
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-96" />
      </PageContainer>
    );
  }

  if (!profile) {
    return (
      <PageContainer>
        <EmptyState
          icon={ArrowLeft}
          title="No active career profile"
          description="Create or select a career profile before viewing opportunities."
          action={
            <Button asChild variant="primary">
              <Link to={`/${org.slug}/context`}>Open context</Link>
            </Button>
          }
        />
      </PageContainer>
    );
  }

  if (opportunityQuery.isError || !opportunityQuery.data) {
    return (
      <PageContainer>
        <InlineAlert tone="danger" title="Job not found">
          This opportunity does not exist in this organization.
        </InlineAlert>
        <Button asChild variant="secondary">
          <Link to={`/${org.slug}/opportunities`}>
            <ArrowLeft className="h-4 w-4" aria-hidden />
            Back to Opportunities
          </Link>
        </Button>
      </PageContainer>
    );
  }

  const opportunity = opportunityQuery.data;
  const { evidence, breakdown, exclusionReasons } = explanationOf(opportunity);
  const updateStatus = (status: OpportunityRow['status']) =>
    statusMutation.mutate({ id: opportunity.id, status });

  const navItems = navQuery.data ?? [];
  const navIndex = navItems.findIndex((item) => item.id === opportunity.id);
  const previous = navIndex > 0 ? navItems[navIndex - 1] : null;
  const next = navIndex >= 0 && navIndex < navItems.length - 1 ? navItems[navIndex + 1] : null;
  const bypassUrl = `https://www.google.com/search?q=${encodeURIComponent(`${opportunity.company} ${opportunity.title} (careers OR greenhouse OR lever OR ashby)`)}`;

  return (
    <PageContainer>
      <PageHeader
        title={opportunity.title}
        description={`${opportunity.company}${opportunity.location ? ` · ${opportunity.location}` : ''}`}
        meta={
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={scoreTone(opportunity.fit_score)}>fit {opportunity.fit_score ?? '—'}</Badge>
            {opportunity.direction ? <Badge tone="info">{opportunity.direction}</Badge> : null}
            <Badge tone="neutral">{opportunity.seniority ?? 'unspecified'}</Badge>
            <Badge tone="neutral">{opportunity.source}</Badge>
            <Badge tone="neutral">{opportunity.status}</Badge>
            {opportunity.date_posted ? <Badge tone="neutral">posted {opportunity.date_posted}</Badge> : null}
          </div>
        }
        actions={
          <>
            <Button asChild variant="ghost" size="sm">
              <Link to={`/${org.slug}/opportunities`}>
                <ArrowLeft className="h-4 w-4" aria-hidden />
                Opportunities
              </Link>
            </Button>
            {opportunity.url ? (
              <Button asChild variant="secondary" size="sm">
                <a href={opportunity.url} target="_blank" rel="noreferrer">
                  <ArrowUpRight className="h-4 w-4" aria-hidden />
                  Open listing
                </a>
              </Button>
            ) : null}
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <Card className="p-3">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-muted">Fit score</div>
          <div className="mt-1 text-2xl font-semibold">{opportunity.fit_score ?? '—'}</div>
        </Card>
        <Card className="p-3">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-muted">Salary</div>
          <div className="mt-1 text-sm">{salary(opportunity) ?? 'Unlisted'}</div>
        </Card>
        <Card className="p-3">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-muted">Age</div>
          <div className="mt-1 text-sm">{ageDays(opportunity)} days</div>
        </Card>
      </div>

      {opportunity.fit_rationale ? (
        <Card className="p-4 text-sm text-muted">{opportunity.fit_rationale}</Card>
      ) : null}

      {saveError ? <InlineAlert tone="danger" title="Could not save">{saveError}</InlineAlert> : null}
      {saveMessage ? <InlineAlert tone="success" title="Saved">{saveMessage}</InlineAlert> : null}

      <Card className="p-4">
        <h2 className="text-sm font-semibold">Job description</h2>
        <div className="mt-2 max-h-[420px] overflow-y-auto whitespace-pre-wrap text-sm leading-6 text-muted">
          {opportunity.description || 'No description captured for this opportunity.'}
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="space-y-3 p-4">
          <div>
            <h2 className="text-sm font-semibold">Application</h2>
            <p className="text-xs text-muted">Track your own application stage separately from the opportunity status.</p>
          </div>
          <FormField label="Stage" htmlFor="application-stage">
            <Select
              id="application-stage"
              value={applicationStage}
              onChange={(event) => setApplicationStage(event.target.value)}
            >
              <option value="draft">Draft</option>
              <option value="applied">Applied</option>
              <option value="followed_up">Followed up</option>
              <option value="interviewing">Interviewing</option>
              <option value="offer">Offer</option>
              <option value="rejected">Rejected</option>
              <option value="withdrawn">Withdrawn</option>
            </Select>
          </FormField>
          <FormField label="Application notes" htmlFor="application-notes">
            <Textarea
              id="application-notes"
              value={applicationNotes}
              onChange={(event) => setApplicationNotes(event.target.value)}
              rows={3}
              placeholder="Recruiter contact, next action, interview notes…"
            />
          </FormField>
          {applicationQuery.data?.applied_at ? (
            <p className="text-xs text-muted">Applied at {new Date(applicationQuery.data.applied_at).toLocaleString()}</p>
          ) : null}
          <Button
            variant="secondary"
            size="sm"
            onClick={() => applicationMutation.mutate()}
            loading={applicationMutation.isPending}
          >
            Save application
          </Button>
        </Card>

        <Card className="space-y-3 p-4">
          <div>
            <h2 className="text-sm font-semibold">Your notes</h2>
            <p className="text-xs text-muted">Why this role is interesting, open questions, or follow-up reminders.</p>
          </div>
          <Textarea
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            rows={6}
            placeholder="Notes about this opportunity…"
          />
          <Button
            variant="secondary"
            size="sm"
            onClick={() => notesMutation.mutate()}
            loading={notesMutation.isPending}
          >
            Save notes
          </Button>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-4">
          <h2 className="text-sm font-semibold">Evidence</h2>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {evidence.length > 0 ? (
              evidence.slice(0, 20).map((item, index) => (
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
        </Card>

        <Card className="p-4">
          <h2 className="text-sm font-semibold">Score breakdown</h2>
          <div className="mt-3 space-y-2">
            {Object.entries(breakdown).length === 0 ? (
              <p className="text-xs text-muted">No breakdown stored.</p>
            ) : (
              Object.entries(breakdown).map(([component, item]) => (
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
              ))
            )}
          </div>
        </Card>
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

      {opportunity.location ? (
        <p className="inline-flex items-center gap-1 text-xs text-muted">
          <MapPin className="h-3.5 w-3.5" aria-hidden />
          {opportunity.location}
        </p>
      ) : null}

      <div className="sticky bottom-0 z-20 -mx-1 mt-2 rounded-card border border-border bg-bg/95 p-2 shadow-lift backdrop-blur">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="sm"
              disabled={!previous}
              onClick={() => previous && navigate(`/${org.slug}/opportunities/${previous.id}`)}
            >
              <ChevronLeft className="h-4 w-4" aria-hidden />
              Previous
            </Button>
            <Button
              variant="ghost"
              size="sm"
              disabled={!next}
              onClick={() => next && navigate(`/${org.slug}/opportunities/${next.id}`)}
            >
              Next
              <ChevronRight className="h-4 w-4" aria-hidden />
            </Button>
          </div>

          <div className="hidden h-6 w-px bg-border sm:block" />

          <Button asChild variant="secondary" size="sm">
            <a href={bypassUrl} target="_blank" rel="noreferrer">
              <Search className="h-3.5 w-3.5" aria-hidden />
              Bypass search
            </a>
          </Button>

          <div className="ml-auto flex flex-wrap items-center gap-2">
            {opportunity.status !== 'shortlisted' ? (
              <Button
                variant="secondary"
                size="sm"
                loading={statusMutation.isPending}
                onClick={() => updateStatus('shortlisted')}
              >
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
                Shortlist
              </Button>
            ) : null}
            {opportunity.status !== 'applied' ? (
              <Button
                variant="primary"
                size="sm"
                loading={statusMutation.isPending}
                onClick={() => updateStatus('applied')}
              >
                Mark applied
              </Button>
            ) : null}
            {opportunity.status !== 'rejected' ? (
              <Button
                variant="danger"
                size="sm"
                loading={statusMutation.isPending}
                onClick={() => updateStatus('rejected')}
              >
                <XCircle className="h-3.5 w-3.5" aria-hidden />
                Reject
              </Button>
            ) : null}
          </div>
        </div>
      </div>
    </PageContainer>
  );
}
