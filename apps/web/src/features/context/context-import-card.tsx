import { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Check, FileUp, Sparkles } from 'lucide-react';
import { parseContextText, type ExtractedFact } from '@workos/core';
import type { ContextFactRow } from '@workos/db';
import { useAuth } from '@/app/auth';
import { getSupabase } from '@/lib/supabase/client';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { FormField } from '@/components/ui/form-field';
import { Textarea } from '@/components/ui/textarea';
import { Select } from '@/components/ui/select';
import { InlineAlert } from '@/components/ui/inline-alert';

export function ContextImportCard({
  orgId,
  careerProfileId,
  existingFacts,
}: {
  orgId: string;
  careerProfileId?: string;
  existingFacts: ContextFactRow[];
}) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [text, setText] = useState('');
  const [source, setSource] = useState('resume');
  const [parsed, setParsed] = useState<ExtractedFact[] | null>(null);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const existing = useMemo(
    () => new Set(existingFacts.map((fact) => `${fact.kind}:${String(fact.value).toLowerCase().trim()}`)),
    [existingFacts],
  );

  const parse = () => {
    setError(null);
    setSuccess(null);
    const facts = parseContextText(text, source);
    setParsed(facts);
    setSelected(new Set(facts.map((_, index) => index)));
    if (facts.length === 0) setError('No facts found. Try pasting bullet points under section headings.');
  };

  const save = async () => {
    if (!parsed || !user) return;
    const chosen = parsed.filter((_, index) => selected.has(index));
    if (chosen.length === 0) return;

    setBusy(true);
    setError(null);
    setSuccess(null);
    try {
      const supabase = getSupabase();
      let profileId = careerProfileId;

      if (!profileId) {
        const { data, error: profileError } = await supabase
          .schema('workos').from('career_profiles')
          .insert({ org_id: orgId, name: 'Career profile', kind: 'personal', owner_user_id: user.id })
          .select('id')
          .single();
        if (profileError) throw profileError;
        profileId = data.id;
      }

      const rows = chosen
        .filter((fact) => !existing.has(`${fact.kind}:${fact.value.toLowerCase().trim()}`))
        .map((fact) => ({
          org_id: orgId,
          career_profile_id: profileId!,
          kind: fact.kind,
          key: fact.key,
          value: fact.value,
          evidence: fact.evidence,
          verified: false,
          created_by: user.id,
        }));

      if (rows.length === 0) {
        setSuccess('Those facts are already in your context.');
        setBusy(false);
        return;
      }

      const { error: insertError } = await supabase.schema('workos').from('context_facts').insert(rows);
      if (insertError) throw insertError;

      await queryClient.invalidateQueries({ queryKey: ['context-facts', orgId] });
      await queryClient.invalidateQueries({ queryKey: ['career-profiles', orgId] });
      await queryClient.invalidateQueries({ queryKey: ['today-counts', orgId] });
      setSuccess(`${rows.length} facts imported. Review and verify them before generating artifacts.`);
      setParsed(null);
      setText('');
      setSelected(new Set());
    } catch (importError) {
      setError(importError instanceof Error ? importError.message : 'Could not import facts');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="h-fit p-5">
      <div className="flex items-center gap-2">
        <FileUp className="h-4 w-4 text-accent" aria-hidden />
        <h2 className="text-sm font-semibold">Import resume or bio</h2>
      </div>
      <p className="mt-1 text-xs text-muted">
        Deterministic extraction. Nothing is saved until you review the preview. Imported facts start unverified.
      </p>

      {error ? (
        <InlineAlert tone="danger" title="Import issue" className="mt-3">
          {error}
        </InlineAlert>
      ) : null}
      {success ? (
        <InlineAlert tone="success" title="Imported" className="mt-3">
          {success}
        </InlineAlert>
      ) : null}

      <div className="mt-3 space-y-3">
        <FormField label="Source" htmlFor="import-source">
          <Select id="import-source" value={source} onChange={(event) => setSource(event.target.value)}>
            <option value="resume">Resume</option>
            <option value="linkedin">LinkedIn export</option>
            <option value="bio">Bio / portfolio</option>
          </Select>
        </FormField>
        <FormField label="Paste text" htmlFor="import-text" hint="Sections like Skills, Experience, Projects, and Education are detected.">
          <Textarea
            id="import-text"
            value={text}
            onChange={(event) => setText(event.target.value)}
            rows={6}
            placeholder={'Skills: Customer Success, Zendesk, SQL\n\nExperience\n- Recovered 61.4% of abandoned signups...'}
          />
        </FormField>
        <div className="flex gap-2">
          <Button type="button" variant="secondary" className="flex-1" onClick={parse} disabled={!text.trim()}>
            <Sparkles className="h-4 w-4" aria-hidden />
            Preview facts
          </Button>
          {parsed ? (
            <Button type="button" variant="primary" className="flex-1" onClick={() => void save()} loading={busy} disabled={selected.size === 0}>
              <Check className="h-4 w-4" aria-hidden />
              Add {selected.size}
            </Button>
          ) : null}
        </div>
      </div>

      {parsed ? (
        <div className="mt-4 space-y-1.5">
          <div className="flex items-center justify-between text-[11px] text-muted">
            <span>{parsed.length} extracted</span>
            <button
              type="button"
              className="underline-offset-2 hover:underline"
              onClick={() =>
                setSelected(
                  selected.size === parsed.length
                    ? new Set()
                    : new Set(parsed.map((_, index) => index)),
                )
              }
            >
              {selected.size === parsed.length ? 'Clear all' : 'Select all'}
            </button>
          </div>
          <div className="max-h-72 space-y-1 overflow-y-auto pr-1">
            {parsed.map((fact, index) => {
              const duplicate = existing.has(`${fact.kind}:${fact.value.toLowerCase().trim()}`);
              return (
                <label
                  key={`${fact.kind}-${index}`}
                  className="flex items-start gap-2 rounded-card border border-border p-2 text-[11px]"
                >
                  <input
                    type="checkbox"
                    className="mt-0.5 h-3.5 w-3.5"
                    checked={selected.has(index)}
                    disabled={duplicate}
                    onChange={(event) => {
                      const next = new Set(selected);
                      if (event.target.checked) next.add(index);
                      else next.delete(index);
                      setSelected(next);
                    }}
                  />
                  <span className="min-w-0">
                    <span className="flex flex-wrap items-center gap-1.5">
                      <Badge tone="neutral">{fact.kind}</Badge>
                      <span className="font-medium">{fact.key}</span>
                      {duplicate ? <Badge tone="warning">already saved</Badge> : null}
                    </span>
                    <span className="mt-0.5 line-clamp-2 block text-muted">{fact.value}</span>
                  </span>
                </label>
              );
            })}
          </div>
        </div>
      ) : null}
    </Card>
  );
}
