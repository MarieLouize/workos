import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { FileText, Mail, MessageSquare, Plus, Send, Sparkles } from 'lucide-react';
import type { ArtifactRow } from '@workos/db';
import { useCurrentOrg } from '@/app/use-current-org';
import { useActiveCareerProfile } from '@/app/career-profile';
import { getSupabase } from '@/lib/supabase/client';
import { PageContainer } from '@/app/app-shell';
import { PageHeader } from '@/components/ui/page-header';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { InlineAlert } from '@/components/ui/inline-alert';
import { Skeleton } from '@/components/ui/skeleton';
import { Stat } from '@/components/ui/stat';

const KIND_META = {
  resume: { label: 'Resume', icon: FileText },
  cover_letter: { label: 'Cover letter', icon: Mail },
  form_answer: { label: 'Form answer', icon: MessageSquare },
  outreach: { label: 'Outreach', icon: Send },
  content_draft: { label: 'Content draft', icon: FileText },
  content_angle: { label: 'Content angle', icon: Sparkles },
} as const;

function statusTone(status: string): 'success' | 'warning' | 'danger' | 'info' | 'neutral' {
  switch (status) {
    case 'approved':
    case 'exported':
      return 'success';
    case 'needs_evidence':
      return 'danger';
    case 'draft':
      return 'info';
    default:
      return 'neutral';
  }
}

const FILTERS = ['all', 'draft', 'needs_evidence', 'approved', 'exported'] as const;

export function StudioListPage() {
  const org = useCurrentOrg();
  const { profile } = useActiveCareerProfile(org.id);
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('all');

  const artifactsQuery = useQuery({
    queryKey: ['artifacts', org.id, profile?.id],
    enabled: Boolean(profile),
    queryFn: async () => {
      const { data, error } = await getSupabase()
        .schema('workos').from('artifacts')
        .select('*')
        .eq('org_id', org.id)
        .eq('career_profile_id', profile!.id)
        .order('created_at', { ascending: false })
        .limit(200);
      if (error) throw error;
      return data ?? [];
    },
  });

  const claimsQuery = useQuery({
    queryKey: ['artifact-claims', org.id],
    queryFn: async () => {
      const { data, error } = await getSupabase()
        .schema('workos').from('artifact_claims')
        .select('artifact_id,support')
        .eq('org_id', org.id)
        .limit(2000);
      if (error) throw error;
      return data ?? [];
    },
  });

  const opportunitiesQuery = useQuery({
    queryKey: ['artifact-opportunities', org.id],
    queryFn: async () => {
      const { data, error } = await getSupabase()
        .schema('workos').from('opportunities')
        .select('id,title,company')
        .eq('org_id', org.id)
        .limit(400);
      if (error) throw error;
      return data ?? [];
    },
  });

  const claimsByArtifact = useMemo(() => {
    const map = new Map<string, { supported: number; weak: number; unsupported: number }>();
    for (const claim of claimsQuery.data ?? []) {
      const current = map.get(claim.artifact_id) ?? { supported: 0, weak: 0, unsupported: 0 };
      if (claim.support === 'supported') current.supported += 1;
      else if (claim.support === 'weak') current.weak += 1;
      else current.unsupported += 1;
      map.set(claim.artifact_id, current);
    }
    return map;
  }, [claimsQuery.data]);

  const opportunityMap = useMemo(
    () => new Map((opportunitiesQuery.data ?? []).map((row) => [row.id, row])),
    [opportunitiesQuery.data],
  );

  const artifacts = artifactsQuery.data ?? [];
  const filtered = filter === 'all' ? artifacts : artifacts.filter((row) => row.status === filter);

  const totals = useMemo(() => {
    let supported = 0;
    let total = 0;
    for (const counts of claimsByArtifact.values()) {
      supported += counts.supported;
      total += counts.supported + counts.weak + counts.unsupported;
    }
    return {
      supported,
      total,
      passRate: total === 0 ? 0 : Math.round((supported / total) * 100),
    };
  }, [claimsByArtifact]);

  const needsEvidence = artifacts.filter((row) => row.status === 'needs_evidence').length;
  const approved = artifacts.filter((row) => row.status === 'approved' || row.status === 'exported').length;

  return (
    <PageContainer>
      <PageHeader
        title="Studio"
        description="Grounded resumes, letters, and answers. Every claim cites a context fact before export."
        meta={<Badge tone="info">{artifacts.length} artifacts</Badge>}
        actions={
          <Button asChild variant="primary">
            <Link to={`/${org.slug}/studio/new`}>
              <Plus className="h-4 w-4" aria-hidden />
              New artifact
            </Link>
          </Button>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Total" value={artifacts.length} />
        <Stat label="Needs evidence" value={needsEvidence} tone={needsEvidence > 0 ? 'warning' : 'default'} />
        <Stat label="Approved / exported" value={approved} tone="success" />
        <Stat label="Grounding pass" value={`${totals.passRate}%`} hint={`${totals.supported}/${totals.total} claims`} />
      </div>

      <div className="flex flex-wrap gap-1.5">
        {FILTERS.map((value) => (
          <Button
            key={value}
            type="button"
            variant={filter === value ? 'secondary' : 'ghost'}
            size="sm"
            onClick={() => setFilter(value)}
          >
            {value.replace('_', ' ')}
          </Button>
        ))}
      </div>

      {artifactsQuery.isLoading ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <Skeleton className="h-40" />
          <Skeleton className="h-40" />
        </div>
      ) : artifactsQuery.isError ? (
        <InlineAlert tone="danger" title="Could not load artifacts">
          {artifactsQuery.error instanceof Error ? artifactsQuery.error.message : 'Unknown error'}
        </InlineAlert>
      ) : artifacts.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="No artifacts yet"
          description="Pick a job from Opportunities and generate a resume, cover letter, or screening answer grounded in your context facts."
          action={
            <Button asChild variant="primary">
              <Link to={`/${org.slug}/studio/new`}>Generate the first artifact</Link>
            </Button>
          }
          secondary={
            <Button asChild variant="secondary">
              <Link to={`/${org.slug}/opportunities`}>Open Opportunities</Link>
            </Button>
          }
        />
      ) : filtered.length === 0 ? (
        <p className="rounded-card border border-dashed border-border p-6 text-center text-sm text-muted">
          Nothing matches this filter.
        </p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {filtered.map((artifact: ArtifactRow) => {
            const meta = KIND_META[artifact.kind] ?? KIND_META.resume;
            const Icon = meta.icon;
            const counts = claimsByArtifact.get(artifact.id);
            const total = counts ? counts.supported + counts.weak + counts.unsupported : 0;
            const passRate = counts && total > 0 ? Math.round((counts.supported / total) * 100) : 0;
            const opportunity = artifact.opportunity_id ? opportunityMap.get(artifact.opportunity_id) : null;

            return (
              <Card key={artifact.id} interactive className="p-4">
                <Link to={`/${org.slug}/studio/${artifact.id}`} className="block">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-2">
                      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-surface-2 text-accent">
                        <Icon className="h-4 w-4" aria-hidden />
                      </span>
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold">{artifact.title}</div>
                        <div className="truncate text-[11px] text-muted">
                          {meta.label}
                          {opportunity ? ` · ${opportunity.company}` : ''}
                        </div>
                      </div>
                    </div>
                    <Badge tone={statusTone(artifact.status)}>{artifact.status.replace('_', ' ')}</Badge>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-muted">
                    <Badge tone={counts?.unsupported ? 'danger' : 'success'}>
                      {passRate}% grounded
                    </Badge>
                    {counts ? (
                      <span>
                        {counts.supported} supported · {counts.weak} weak · {counts.unsupported} unsupported
                      </span>
                    ) : (
                      <span>No claims recorded</span>
                    )}
                  </div>

                  <div className="mt-2 flex items-center justify-between text-[10px] text-muted">
                    <span>{artifact.model ?? 'deterministic'}</span>
                    <span>{new Date(artifact.created_at).toLocaleString()}</span>
                  </div>
                </Link>
              </Card>
            );
          })}
        </div>
      )}
    </PageContainer>
  );
}
