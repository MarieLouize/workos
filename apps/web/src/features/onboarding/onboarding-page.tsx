import { useMemo, useState, type FormEvent } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { Building2, Sparkles } from 'lucide-react';
import { useAuth } from '@/app/auth';
import { defaultSearchProfileConfig } from '@workos/core';
import type { Json } from '@workos/db';
import { getSupabase } from '@/lib/supabase/client';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { InlineAlert } from '@/components/ui/inline-alert';

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}

export function OnboardingPage() {
  const { user, orgs, refreshOrgs } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const effectiveSlug = useMemo(() => (slugTouched ? slug : slugify(name)), [name, slug, slugTouched]);

  if (orgs.length > 0) return <Navigate to={`/${orgs[0]!.slug}/today`} replace />;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setBusy(true);

    try {
      const supabase = getSupabase();
      if (!user) throw new Error('Sign in first');
      if (effectiveSlug.length < 3) throw new Error('Workspace URL must be at least 3 characters');

      const { data: orgId, error: orgError } = await supabase.rpc('create_organization', {
        p_name: name.trim(),
        p_slug: effectiveSlug,
      });
      if (orgError) throw new Error(orgError.message);
      if (!orgId) throw new Error('Workspace was not created');

      const { data: careerProfile, error: profileError } = await supabase
        .from('career_profiles')
        .insert({
          org_id: orgId as string,
          name: `${name.trim()} career`,
          kind: 'personal',
          owner_user_id: user.id,
        })
        .select('id')
        .single();
      if (profileError) throw new Error(profileError.message);

      const { error: searchError } = await supabase.from('search_profiles').insert({
        org_id: orgId as string,
        career_profile_id: careerProfile.id,
        name: 'My first search',
        description: 'Starter profile. Edit directions, seniority, sources, and scoring in Hunt.',
        config: defaultSearchProfileConfig() as unknown as Json,
        created_by: user.id,
      });
      if (searchError) throw new Error(searchError.message);

      await refreshOrgs();
      navigate(`/${effectiveSlug}/today`, { replace: true });
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Could not create workspace');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-bg p-5">
      <div className="w-full max-w-lg">
        <div className="mb-6 flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent text-sm font-bold text-[var(--accent-contrast)]">
            W
          </span>
          <span className="text-sm font-semibold">WorkOS</span>
        </div>

        <Card className="p-6">
          <div className="flex items-center gap-2 text-accent">
            <Building2 className="h-5 w-5" aria-hidden />
            <span className="text-xs font-semibold uppercase tracking-wider">Create your workspace</span>
          </div>
          <h1 className="mt-3 text-2xl font-semibold tracking-tight">Set up your team</h1>
          <p className="mt-1 text-sm text-muted">
            A workspace holds your career profiles, job searches, and artifacts. You will be the owner.
          </p>

          {error ? (
            <InlineAlert tone="danger" title="Could not create workspace" className="mt-4">
              {error}
            </InlineAlert>
          ) : null}

          <form className="mt-5 space-y-4" onSubmit={submit}>
            <FormField label="Workspace name" htmlFor="org-name" required>
              <Input
                id="org-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Acme Career Lab"
                required
                minLength={2}
                maxLength={80}
              />
            </FormField>
            <FormField
              label="Workspace URL"
              htmlFor="org-slug"
              required
              hint="Lowercase letters, numbers, and hyphens. At least 3 characters."
            >
              <div className="flex items-center gap-2">
                <span className="text-xs text-muted">workos.app/</span>
                <Input
                  id="org-slug"
                  value={effectiveSlug}
                  onChange={(event) => {
                    setSlugTouched(true);
                    setSlug(slugify(event.target.value));
                  }}
                  placeholder="acme-career"
                  required
                  minLength={3}
                  maxLength={40}
                  pattern="[a-z0-9](?:[a-z0-9-]*[a-z0-9])?"
                />
              </div>
            </FormField>

            <Card className="bg-surface-2/40 p-3 text-xs text-muted">
              <div className="flex items-center gap-2 font-medium text-fg">
                <Sparkles className="h-3.5 w-3.5 text-accent" aria-hidden />
                What gets created
              </div>
              <ul className="mt-2 list-disc space-y-1 pl-4">
                <li>Your workspace with owner membership.</li>
                <li>A personal career profile for context facts.</li>
                <li>A starter search profile you can edit — nothing is hardcoded.</li>
              </ul>
            </Card>

            <Button type="submit" variant="primary" className="w-full" loading={busy} disabled={!name || effectiveSlug.length < 3}>
              Create workspace
            </Button>
          </form>
        </Card>
      </div>
    </div>
  );
}
