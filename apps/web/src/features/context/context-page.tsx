import { useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Database, Plus, ShieldCheck, Trash2 } from 'lucide-react';
import type { Json } from '@workos/db';
import { useCurrentOrg } from '@/app/use-current-org';
import { useAuth } from '@/app/auth';
import { getSupabase } from '@/lib/supabase/client';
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
import { ContextImportCard } from './context-import-card';

const FACT_KINDS = [
  'skill',
  'experience',
  'metric',
  'constraint',
  'voice',
  'preference',
  'education',
  'project',
] as const;

type FactKind = (typeof FACT_KINDS)[number];

export function ContextPage() {
  const org = useCurrentOrg();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [kind, setKind] = useState<FactKind>('skill');
  const [key, setKey] = useState('');
  const [value, setValue] = useState('');
  const [evidence, setEvidence] = useState('');
  const [verified, setVerified] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const careerQuery = useQuery({
    queryKey: ['career-profiles', org.id],
    queryFn: async () => {
      const { data, error: queryError } = await getSupabase()
        .from('career_profiles')
        .select('*')
        .eq('org_id', org.id)
        .order('created_at', { ascending: true });
      if (queryError) throw queryError;
      return data ?? [];
    },
  });

  const factsQuery = useQuery({
    queryKey: ['context-facts', org.id],
    queryFn: async () => {
      const { data, error: queryError } = await getSupabase()
        .from('context_facts')
        .select('*')
        .eq('org_id', org.id)
        .order('created_at', { ascending: false });
      if (queryError) throw queryError;
      return data ?? [];
    },
  });

  const careerProfile = careerQuery.data?.[0];

  const addFact = async (event: FormEvent) => {
    event.preventDefault();
    if (!user) return;
    setBusy(true);
    setError(null);
    try {
      const supabase = getSupabase();
      let careerProfileId = careerProfile?.id;

      if (!careerProfileId) {
        const { data, error: profileError } = await supabase
          .from('career_profiles')
          .insert({ org_id: org.id, name: `${org.name} career`, kind: 'personal', owner_user_id: user.id })
          .select('id')
          .single();
        if (profileError) throw profileError;
        careerProfileId = data.id;
      }

      const { error: insertError } = await supabase.from('context_facts').insert({
        org_id: org.id,
        career_profile_id: careerProfileId,
        kind,
        key: key.trim(),
        value: value.trim() as unknown as Json,
        evidence: evidence.trim() || null,
        verified,
        verified_by: verified ? user.id : null,
        created_by: user.id,
      });
      if (insertError) throw insertError;

      setKey('');
      setValue('');
      setEvidence('');
      setVerified(false);
      await queryClient.invalidateQueries({ queryKey: ['context-facts', org.id] });
      await queryClient.invalidateQueries({ queryKey: ['career-profiles', org.id] });
      await queryClient.invalidateQueries({ queryKey: ['today-counts', org.id] });
    } catch (insertError) {
      setError(insertError instanceof Error ? insertError.message : 'Could not save fact');
    } finally {
      setBusy(false);
    }
  };

  const removeFact = async (id: string) => {
    const { error: deleteError } = await getSupabase().from('context_facts').delete().eq('id', id).eq('org_id', org.id);
    if (deleteError) {
      setError(deleteError.message);
      return;
    }
    await queryClient.invalidateQueries({ queryKey: ['context-facts', org.id] });
    await queryClient.invalidateQueries({ queryKey: ['today-counts', org.id] });
  };

  const facts = factsQuery.data ?? [];

  return (
    <PageContainer>
      <PageHeader
        title="Context"
        description="The evidence store behind every generated artifact. Facts stay structured so claims can be traced."
        meta={<Badge tone="info">{facts.length} facts</Badge>}
      />

      <div className="grid gap-4 lg:grid-cols-[1fr_1.3fr]">
        <div className="space-y-4">
        <Card className="h-fit p-5">
          <div className="flex items-center gap-2">
            <Plus className="h-4 w-4 text-accent" aria-hidden />
            <h2 className="text-sm font-semibold">Add a fact</h2>
          </div>
          <p className="mt-1 text-xs text-muted">
            Only verified facts should be cited in artifacts. Unverified facts are allowed but marked.
          </p>

          {error ? (
            <InlineAlert tone="danger" title="Could not save" className="mt-3">
              {error}
            </InlineAlert>
          ) : null}

          <form className="mt-4 space-y-3" onSubmit={addFact}>
            <FormField label="Kind" htmlFor="fact-kind" required>
              <Select id="fact-kind" value={kind} onChange={(event) => setKind(event.target.value as FactKind)}>
                {FACT_KINDS.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </Select>
            </FormField>
            <FormField label="Key" htmlFor="fact-key" required hint="A short label, e.g. “Zendesk administration”">
              <Input id="fact-key" value={key} onChange={(event) => setKey(event.target.value)} required maxLength={160} />
            </FormField>
            <FormField label="Value" htmlFor="fact-value" required>
              <Textarea id="fact-value" value={value} onChange={(event) => setValue(event.target.value)} required rows={3} />
            </FormField>
            <FormField label="Evidence" htmlFor="fact-evidence" hint="Link, proof id, or a concrete description.">
              <Input id="fact-evidence" value={evidence} onChange={(event) => setEvidence(event.target.value)} />
            </FormField>
            <label className="flex items-center gap-2 text-xs text-muted">
              <input
                type="checkbox"
                checked={verified}
                onChange={(event) => setVerified(event.target.checked)}
                className="h-4 w-4 rounded border-border"
              />
              Mark as verified (safe to cite)
            </label>
            <Button type="submit" variant="primary" className="w-full" loading={busy} disabled={!key || !value}>
              Add fact
            </Button>
          </form>
        </Card>
        <ContextImportCard orgId={org.id} careerProfileId={careerProfile?.id} existingFacts={facts} />
        </div>

        <div className="space-y-3">
          {factsQuery.isLoading ? (
            <>
              <Skeleton className="h-24" />
              <Skeleton className="h-24" />
            </>
          ) : factsQuery.isError ? (
            <InlineAlert tone="danger" title="Could not load facts">
              {factsQuery.error instanceof Error ? factsQuery.error.message : 'Unknown error'}
            </InlineAlert>
          ) : facts.length === 0 ? (
            <EmptyState
              icon={Database}
              title="No context facts yet"
              description="Add your first skill or constraint. Artifacts will cite these facts instead of inventing details."
            />
          ) : (
            facts.map((fact) => (
              <Card key={fact.id} className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone="neutral">{fact.kind}</Badge>
                      <span className="text-sm font-medium">{fact.key}</span>
                      {fact.verified ? (
                        <Badge tone="success">
                          <ShieldCheck className="h-3 w-3" aria-hidden /> verified
                        </Badge>
                      ) : (
                        <Badge tone="warning">unverified</Badge>
                      )}
                    </div>
                    <p className="mt-1 break-words text-sm text-muted">
                      {typeof fact.value === 'string' ? fact.value : JSON.stringify(fact.value)}
                    </p>
                    {fact.evidence ? (
                      <p className="mt-1 text-[11px] text-muted">Evidence: {fact.evidence}</p>
                    ) : null}
                  </div>
                  <Button variant="ghost" size="sm" onClick={() => void removeFact(fact.id)} aria-label={`Delete ${fact.key}`}>
                    <Trash2 className="h-4 w-4" aria-hidden />
                  </Button>
                </div>
              </Card>
            ))
          )}
        </div>
      </div>
    </PageContainer>
  );
}
