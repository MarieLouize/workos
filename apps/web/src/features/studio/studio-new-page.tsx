import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Briefcase, FileText, Sparkles } from 'lucide-react';
import { ARTIFACT_KINDS, type ArtifactKind } from '@workos/core';
import type { ArtifactRow } from '@workos/db';
import { useCurrentOrg } from '@/app/use-current-org';
import { useActiveCareerProfile } from '@/app/career-profile';
import { getSupabase } from '@/lib/supabase/client';
import { apiFetch } from '@/lib/api/client';
import { PageContainer } from '@/app/app-shell';
import { PageHeader } from '@/components/ui/page-header';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form-field';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { EmptyState } from '@/components/ui/empty-state';
import { InlineAlert } from '@/components/ui/inline-alert';
import { Skeleton } from '@/components/ui/skeleton';

const KINDS: Array<{ value: ArtifactKind; label: string; hint: string }> = [
  { value: 'resume', label: 'Tailored resume', hint: 'Selected achievements, reordered for this listing.' },
  { value: 'cover_letter', label: 'Cover letter', hint: 'Short, grounded letter with 3–6 claims.' },
  { value: 'form_answer', label: 'Screening answer', hint: 'Answer one application question from your facts.' },
];

export function StudioNewPage() {
  const org = useCurrentOrg();
  const { profile } = useActiveCareerProfile(org.id);
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [opportunityId, setOpportunityId] = useState(params.get('opportunity') ?? '');
  const initialKind = params.get('kind');
  const [kind, setKind] = useState<ArtifactKind>(
    ARTIFACT_KINDS.includes(initialKind as ArtifactKind) ? (initialKind as ArtifactKind) : 'resume',
  );
  const [question, setQuestion] = useState('');
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const opportunitiesQuery = useQuery({
    queryKey: ['studio-opportunities', org.id, profile?.id],
    enabled: Boolean(profile),
    queryFn: async () => {
      const { data, error: queryError } = await getSupabase()
        .schema('workos').from('opportunities')
        .select('*')
        .eq('org_id', org.id)
        .eq('career_profile_id', profile!.id)
        .in('status', ['new', 'shortlisted', 'applied'])
        .order('fit_score', { ascending: false })
        .limit(300);
      if (queryError) throw queryError;
      return data ?? [];
    },
  });

  const factsQuery = useQuery({
    queryKey: ['context-facts', org.id, profile?.id],
    enabled: Boolean(profile),
    queryFn: async () => {
      const { data, error: queryError } = await getSupabase()
        .schema('workos').from('context_facts')
        .select('career_profile_id,verified')
        .eq('org_id', org.id)
        .eq('career_profile_id', profile!.id)
        .limit(500);
      if (queryError) throw queryError;
      return data ?? [];
    },
  });

  const opportunities = opportunitiesQuery.data ?? [];
  const selected = opportunities.find((row) => row.id === opportunityId) ?? opportunities[0];
  const selectedFacts = useMemo(
    () => (factsQuery.data ?? []).filter((fact) => fact.career_profile_id === selected?.career_profile_id),
    [factsQuery.data, selected?.career_profile_id],
  );
  const verifiedFacts = selectedFacts.filter((fact) => fact.verified).length;

  useEffect(() => {
    if (!opportunityId && opportunities.length > 0) {
      setOpportunityId(opportunities[0]!.id);
    }
  }, [opportunityId, opportunities]);

  const generate = async () => {
    if (!selected) return;
    setGenerating(true);
    setError(null);
    try {
      const result = await apiFetch<{ artifact: ArtifactRow }>(
        `/v1/orgs/${org.id}/opportunities/${selected.id}/artifacts`,
        {
          method: 'POST',
          body: JSON.stringify({
            kind,
            ...(kind === 'form_answer' ? { question } : {}),
          }),
        },
        org.id,
      );
      navigate(`/${org.slug}/studio/${result.artifact.id}`);
    } catch (generateError) {
      setError(generateError instanceof Error ? generateError.message : 'Could not generate artifact');
    } finally {
      setGenerating(false);
    }
  };

  return (
    <PageContainer>
      <PageHeader
        title="New artifact"
        description="Choose a job and an artifact. Generation uses only your context facts; unsupported claims are flagged."
        actions={
          <Button asChild variant="ghost" size="sm">
            <Link to={`/${org.slug}/studio`}>
              <ArrowLeft className="h-4 w-4" aria-hidden />
              Studio
            </Link>
          </Button>
        }
      />

      {opportunitiesQuery.isLoading ? (
        <Skeleton className="h-96" />
      ) : opportunitiesQuery.isError ? (
        <InlineAlert tone="danger" title="Could not load opportunities">
          {opportunitiesQuery.error instanceof Error ? opportunitiesQuery.error.message : 'Unknown error'}
        </InlineAlert>
      ) : opportunities.length === 0 ? (
        <EmptyState
          icon={Briefcase}
          title="No jobs to tailor against"
          description="Run a search profile first. Artifacts are generated against a specific listing."
          action={
            <Button asChild variant="primary">
              <Link to={`/${org.slug}/hunt`}>Open Hunt</Link>
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-[1fr_1fr]">
          <Card className="space-y-4 p-4">
            <FormField label="Opportunity" htmlFor="artifact-opportunity" required>
              <Select
                id="artifact-opportunity"
                value={selected?.id ?? ''}
                onChange={(event) => setOpportunityId(event.target.value)}
              >
                {opportunities.map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.title} · {row.company} ({row.fit_score ?? '—'})
                  </option>
                ))}
              </Select>
            </FormField>

            <FormField label="Artifact type" htmlFor="artifact-kind" required>
              <Select
                id="artifact-kind"
                value={kind}
                onChange={(event) => setKind(event.target.value as ArtifactKind)}
              >
                {KINDS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </FormField>

            {kind === 'form_answer' ? (
              <FormField label="Screening question" htmlFor="artifact-question" required>
                <Textarea
                  id="artifact-question"
                  value={question}
                  onChange={(event) => setQuestion(event.target.value)}
                  rows={3}
                  placeholder="Paste the application question here."
                />
              </FormField>
            ) : null}

            {selected ? (
              <div className="rounded-card border border-border bg-surface-2/40 p-3 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{selected.title}</span>
                  <Badge tone="neutral">{selected.company}</Badge>
                  <Badge tone="info">fit {selected.fit_score ?? '—'}</Badge>
                </div>
                <p className="mt-1 text-muted">
                  {selected.location ?? 'Location unknown'} · {selected.direction ?? 'unclassified'}
                </p>
                {selected.description ? (
                  <p className="mt-2 line-clamp-4 text-muted">{selected.description}</p>
                ) : null}
              </div>
            ) : null}

            {selectedFacts.length === 0 ? (
              <InlineAlert tone="warning" title="No context facts for this profile">
                Add and verify facts before generating. <Link className="underline" to={`/${org.slug}/settings/context`}>Open Context</Link>.
              </InlineAlert>
            ) : (
              <p className="text-[11px] text-muted">
                {selectedFacts.length} facts available · {verifiedFacts} verified. Unverified facts can be cited but will be flagged.
              </p>
            )}

            {error ? (
              <InlineAlert tone="danger" title="Generation failed">
                {error}
              </InlineAlert>
            ) : null}

            <Button
              type="button"
              variant="primary"
              className="w-full"
              loading={generating}
              disabled={
                !selected ||
                selectedFacts.length === 0 ||
                (kind === 'form_answer' && question.trim().length === 0)
              }
              onClick={() => void generate()}
            >
              <Sparkles className="h-4 w-4" aria-hidden />
              {generating ? 'Drafting from your facts…' : 'Generate grounded artifact'}
            </Button>
          </Card>

          <Card className="h-fit p-4">
            <div className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-accent" aria-hidden />
              <h2 className="text-sm font-semibold">What generation does</h2>
            </div>
            <ol className="mt-3 space-y-2 text-xs text-muted">
              <li><span className="font-medium text-fg">1. Retrieves</span> the most relevant context facts for the listing.</li>
              <li><span className="font-medium text-fg">2. Drafts</span> structured JSON, requiring a fact id on every block.</li>
              <li><span className="font-medium text-fg">3. Audits</span> citations, numbers, and vocabulary against those facts.</li>
              <li><span className="font-medium text-fg">4. Flags</span> unsupported claims so export is blocked until fixed.</li>
            </ol>
            <p className="mt-3 rounded-card border border-border bg-surface-2/40 p-3 text-[11px] text-muted">
              Without an LLM key the deterministic drafter is used. It quotes your facts directly and still produces a
              complete claim ledger, so the flow is testable offline.
            </p>
          </Card>
        </div>
      )}
    </PageContainer>
  );
}
