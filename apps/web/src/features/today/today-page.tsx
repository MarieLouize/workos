import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Briefcase, CheckCircle2, Circle, FileText, Layers, Sparkles } from 'lucide-react';
import { useCurrentOrg } from '@/app/use-current-org';
import { useAuth } from '@/app/auth';
import { useActiveCareerProfile } from '@/app/career-profile';
import { getSupabase } from '@/lib/supabase/client';
import { PageContainer } from '@/app/app-shell';
import { PageHeader } from '@/components/ui/page-header';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Stat } from '@/components/ui/stat';
import { Skeleton } from '@/components/ui/skeleton';
import { InlineAlert } from '@/components/ui/inline-alert';

interface Counts {
  profiles: number;
  facts: number;
  opportunities: number;
  artifacts: number;
}

export function TodayPage() {
  const org = useCurrentOrg();
  const { user } = useAuth();
  const { profile } = useActiveCareerProfile(org.id);

  const countsQuery = useQuery({
    queryKey: ['today-counts', org.id, profile?.id],
    enabled: Boolean(profile),
    queryFn: async (): Promise<Counts> => {
      if (!profile) return { profiles: 0, facts: 0, opportunities: 0, artifacts: 0 };
      const supabase = getSupabase();
      const [profiles, facts, opportunities, artifacts] = await Promise.all([
        supabase.schema('workos').from('search_profiles').select('*', { count: 'exact', head: true }).eq('org_id', org.id).eq('career_profile_id', profile.id),
        supabase.schema('workos').from('context_facts').select('*', { count: 'exact', head: true }).eq('org_id', org.id).eq('career_profile_id', profile.id),
        supabase.schema('workos').from('opportunities').select('*', { count: 'exact', head: true }).eq('org_id', org.id).eq('career_profile_id', profile.id).eq('status', 'new'),
        supabase.schema('workos').from('artifacts').select('*', { count: 'exact', head: true }).eq('org_id', org.id).eq('career_profile_id', profile.id),
      ]);
      const error = profiles.error ?? facts.error ?? opportunities.error ?? artifacts.error;
      if (error) throw error;
      return {
        profiles: profiles.count ?? 0,
        facts: facts.count ?? 0,
        opportunities: opportunities.count ?? 0,
        artifacts: artifacts.count ?? 0,
      };
    },
  });

  const counts = countsQuery.data;

  const checklist = [
    {
      done: true,
      title: 'Create your workspace',
      body: 'You are signed in with owner access.',
      to: `/${org.slug}/settings`,
      cta: 'View settings',
    },
    {
      done: counts ? counts.profiles > 0 : false,
      title: 'Create a configurable search',
      body: 'Directions, seniority, sources, and scoring are all data — not code.',
      to: `/${org.slug}/hunt`,
      cta: 'Open Hunt',
    },
    {
      done: counts ? counts.facts > 0 : false,
      title: 'Add evidence to your context',
      body: 'Skills, metrics, and constraints become the grounding store for artifacts.',
      to: `/${org.slug}/context`,
      cta: 'Add context',
    },
    {
      done: counts ? counts.opportunities > 0 : false,
      title: 'Run a search',
      body: 'Scraping and scheduled runs land in Phase 2.',
      to: `/${org.slug}/hunt`,
      cta: 'Review profiles',
    },
    {
      done: counts ? counts.artifacts > 0 : false,
      title: 'Generate a grounded artifact',
      body: 'The claim ledger and citation UI land in Phase 3.',
      to: `/${org.slug}/studio`,
      cta: 'Open Studio',
    },
  ];

  return (
    <PageContainer>
      <PageHeader
        title="Today"
        description={`Your operating surface for ${org.name}${profile ? ` · ${profile.name}` : ''}. One queue for hunting and publishing.`}
        meta={<Badge tone="info">{org.role}</Badge>}
        actions={
          <Button asChild variant="primary">
            <Link to={`/${org.slug}/hunt`}>
              Open Hunt
              <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
          </Button>
        }
      />

      {countsQuery.isError ? (
        <InlineAlert tone="danger" title="Could not load workspace">
          {countsQuery.error instanceof Error ? countsQuery.error.message : 'Unknown error'}
        </InlineAlert>
      ) : null}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {countsQuery.isLoading || !counts ? (
          [0, 1, 2, 3].map((index) => <Skeleton key={index} className="h-20" />)
        ) : (
          <>
            <Stat label="Search profiles" value={counts.profiles} />
            <Stat label="Context facts" value={counts.facts} />
            <Stat label="New matches" value={counts.opportunities} />
            <Stat label="Artifacts" value={counts.artifacts} />
          </>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <Card className="p-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold">Phase 0 checklist</h2>
              <p className="text-xs text-muted">A real workspace you can grow into the full product.</p>
            </div>
            <Badge tone="success">foundation</Badge>
          </div>

          <ul className="mt-4 space-y-3">
            {checklist.map((item) => (
              <li key={item.title} className="flex gap-3 rounded-card border border-border p-3">
                {item.done ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden />
                ) : (
                  <Circle className="mt-0.5 h-4 w-4 shrink-0 text-muted" aria-hidden />
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium">{item.title}</span>
                    {!item.done ? <Badge tone="neutral">next</Badge> : null}
                  </div>
                  <p className="mt-0.5 text-xs text-muted">{item.body}</p>
                </div>
                <Button asChild variant="ghost" size="sm" className="shrink-0">
                  <Link to={item.to}>{item.cta}</Link>
                </Button>
              </li>
            ))}
          </ul>
        </Card>

        <div className="space-y-4">
          <Card className="p-5">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-accent" aria-hidden />
              <h2 className="text-sm font-semibold">Why this version exists</h2>
            </div>
            <p className="mt-2 text-sm text-muted">
              The legacy app hardcoded job directions and seniority. This version stores them per
              search profile, validates them with Zod, and freezes a snapshot on every run so results
              are reproducible and explainable.
            </p>
            <Button asChild variant="secondary" size="sm" className="mt-3">
              <Link to={`/${org.slug}/hunt`}>See the config</Link>
            </Button>
          </Card>

          <Card className="p-5">
            <h2 className="text-sm font-semibold">Signed in as</h2>
            <p className="mt-1 truncate text-sm text-muted">{user?.email}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Badge tone="info">{org.name}</Badge>
              <Badge tone="neutral">RLS active</Badge>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2 text-xs text-muted">
              <div className="flex items-center gap-1.5">
                <Briefcase className="h-3.5 w-3.5" aria-hidden /> Hunt
              </div>
              <div className="flex items-center gap-1.5">
                <FileText className="h-3.5 w-3.5" aria-hidden /> Studio
              </div>
              <div className="flex items-center gap-1.5">
                <Layers className="h-3.5 w-3.5" aria-hidden /> Context
              </div>
            </div>
          </Card>
        </div>
      </div>
    </PageContainer>
  );
}
