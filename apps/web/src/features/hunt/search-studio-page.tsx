import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ExternalLink, Power, RotateCcw, Save } from 'lucide-react';
import {
  dryRunPreview,
  searchProfileConfigSchema,
  type SearchProfileConfig,
} from '@workos/core';
import type { Json, SearchProfileRow } from '@workos/db';
import { useCurrentOrg } from '@/app/use-current-org';
import { useAuth } from '@/app/auth';
import type { OrgSummary } from '@/app/auth';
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
import { InlineAlert } from '@/components/ui/inline-alert';
import { Skeleton } from '@/components/ui/skeleton';
import { ConfigEditor } from './components/config-editor';
import { LivePreview } from './components/live-preview';
import { RunPanel } from './components/run-panel';
import { VersionHistory } from './components/version-history';
import { cloneConfig, issueLabel } from './config-utils';

interface DryRunResponse {
  source: 'draft' | 'stored';
  summary: { total: number; matched: number };
}

function StudioEditor({ profile, org }: { profile: SearchProfileRow; org: OrgSummary }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const parsed = searchProfileConfigSchema.safeParse(profile.config);

  const [draft, setDraft] = useState<SearchProfileConfig | null>(() =>
    parsed.success ? cloneConfig(parsed.data) : null,
  );
  const [name, setName] = useState(profile.name);
  const [description, setDescription] = useState(profile.description ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [verification, setVerification] = useState<{
    total: number;
    matched: number;
    localTotal: number;
    localMatched: number;
    source: string;
    error?: string;
  } | null>(null);

  const validation = useMemo(
    () => (draft ? searchProfileConfigSchema.safeParse(draft) : null),
    [draft],
  );

  const changeDraft = (next: SearchProfileConfig) => {
    setDraft(next);
    setSuccess(null);
    setVerification(null);
  };

  const dirty =
    Boolean(draft) &&
    (JSON.stringify(draft) !== JSON.stringify(parsed.success ? parsed.data : {}) ||
      name !== profile.name ||
      description !== (profile.description ?? ''));

  const toggleActive = useMutation({
    mutationFn: async () => {
      const { error: updateError } = await getSupabase()
        .schema('workos').from('search_profiles')
        .update({ active: !profile.active })
        .eq('id', profile.id)
        .eq('org_id', org.id);
      if (updateError) throw updateError;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['search-profile', org.id, profile.id] });
      await queryClient.invalidateQueries({ queryKey: ['search-profiles', org.id] });
    },
    onError: (mutationError) => {
      setError(mutationError instanceof Error ? mutationError.message : 'Could not update profile');
    },
  });

  if (!parsed.success || !draft) {
    return (
      <PageContainer>
        <InlineAlert tone="danger" title="Stored config is invalid">
          {!parsed.success ? parsed.error.issues.map(issueLabel).join(' · ') : 'Could not read config.'}
        </InlineAlert>
        <Button asChild variant="secondary">
          <Link to={`/${org.slug}/hunt`}>
            <ArrowLeft className="h-4 w-4" aria-hidden />
            Back to Hunt
          </Link>
        </Button>
      </PageContainer>
    );
  }

  const save = async () => {
    if (!validation?.success) return;
    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      const { error: updateError } = await getSupabase()
        .schema('workos').from('search_profiles')
        .update({
          name: name.trim(),
          description: description.trim() || null,
          config: validation.data as unknown as NonNullable<Json>,
        })
        .eq('id', profile.id)
        .eq('org_id', org.id);
      if (updateError) throw updateError;

      await queryClient.invalidateQueries({ queryKey: ['search-profile', org.id, profile.id] });
      await queryClient.invalidateQueries({ queryKey: ['search-profiles', org.id] });
      await queryClient.invalidateQueries({ queryKey: ['search-profile-versions', profile.id] });
      setName(name.trim());
      setDescription(description.trim());
      setSuccess('Saved. A new version snapshot was created.');
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Could not save profile');
    } finally {
      setSaving(false);
    }
  };

  const reset = () => {
    setDraft(cloneConfig(parsed.data));
    setName(profile.name);
    setDescription(profile.description ?? '');
    setSuccess(null);
    setError(null);
    setVerification(null);
  };

  const loadVersion = (version: number, config: unknown) => {
    const next = searchProfileConfigSchema.safeParse(config);
    if (!next.success) return;
    setDraft(cloneConfig(next.data));
    setSuccess(`Loaded v${version} into the editor. Save to apply it.`);
    setError(null);
  };

  const verifyOnServer = async () => {
    if (!validation?.success) return;
    setVerifying(true);
    setError(null);
    try {
      const local = dryRunPreview({ config: validation.data });
      const response = await apiFetch<DryRunResponse>(
        `/v1/orgs/${org.id}/search-profiles/${profile.id}/dry-run`,
        { method: 'POST', body: JSON.stringify({ config: validation.data, limit: 6 }) },
        org.id,
      );
      setVerification({
        total: response.summary.total,
        matched: response.summary.matched,
        localTotal: local.total,
        localMatched: local.matched,
        source: response.source,
      });
    } catch (verifyError) {
      setVerification({
        total: 0,
        matched: 0,
        localTotal: 0,
        localMatched: 0,
        source: 'draft',
        error: verifyError instanceof Error ? verifyError.message : 'Dry run failed',
      });
    } finally {
      setVerifying(false);
    }
  };

  return (
    <PageContainer>
      <PageHeader
        title={name || 'Untitled search'}
        description="Tune directions, filters, sources, and scoring. The preview updates immediately."
        meta={
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={profile.active ? 'success' : 'neutral'}>
              {profile.active ? 'active' : 'paused'}
            </Badge>
            <Badge tone="neutral">v{profile.version}</Badge>
            {dirty ? <Badge tone="warning">unsaved</Badge> : null}
            {user ? <Badge tone="info">{org.role}</Badge> : null}
          </div>
        }
        actions={
          <>
            <Button asChild variant="ghost" size="sm">
              <Link to={`/${org.slug}/hunt`}>
                <ArrowLeft className="h-4 w-4" aria-hidden />
                Hunt
              </Link>
            </Button>
            <Button asChild variant="secondary" size="sm">
              <Link to={`/${org.slug}/playground?profile=${profile.id}`}>
                <ExternalLink className="h-4 w-4" aria-hidden />
                Playground
              </Link>
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => toggleActive.mutate()}
              loading={toggleActive.isPending}
              disabled={org.role === 'viewer'}
            >
              <Power className="h-4 w-4" aria-hidden />
              {profile.active ? 'Pause' : 'Activate'}
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={reset} disabled={!dirty}>
              <RotateCcw className="h-4 w-4" aria-hidden />
              Reset
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={() => void save()}
              loading={saving}
              disabled={!dirty || !validation?.success}
            >
              <Save className="h-4 w-4" aria-hidden />
              Save
            </Button>
          </>
        }
      />

      {error ? (
        <InlineAlert tone="danger" title="Could not save">
          {error}
        </InlineAlert>
      ) : null}
      {success ? (
        <InlineAlert tone="success" title="Profile updated">
          {success}
        </InlineAlert>
      ) : null}
      {validation && !validation.success ? (
        <InlineAlert tone="danger" title="Fix validation errors before saving">
          <ul className="list-disc pl-4">
            {validation.error.issues.slice(0, 5).map((issue) => (
              <li key={`${issue.path.join('.')}-${issue.message}`}>{issueLabel(issue)}</li>
            ))}
          </ul>
        </InlineAlert>
      ) : null}

      <RunPanel
        org={org}
        profileId={profile.id}
        profileActive={profile.active}
        hasUnsavedChanges={dirty}
        runsVersion={profile.version}
      />

      <div className="grid gap-4 lg:grid-cols-[1.35fr_1fr]">
        <div className="space-y-4">
          <Card className="space-y-3 p-4">
            <FormField label="Profile name" htmlFor="profile-name" required>
              <Input
                id="profile-name"
                value={name}
                onChange={(event) => {
                  setName(event.target.value);
                  setSuccess(null);
                }}
                maxLength={120}
              />
            </FormField>
            <FormField label="Description" htmlFor="profile-description">
              <Textarea
                id="profile-description"
                value={description}
                onChange={(event) => {
                  setDescription(event.target.value);
                  setSuccess(null);
                }}
                rows={2}
                placeholder="What is this search for?"
              />
            </FormField>
          </Card>

          <ConfigEditor draft={draft} onChange={changeDraft} />

          <VersionHistory
            profileId={profile.id}
            currentVersion={profile.version}
            onLoad={loadVersion}
          />
        </div>

        <div className="lg:sticky lg:top-20 lg:h-fit">
          <LivePreview
            config={draft}
            onVerify={validation?.success ? () => void verifyOnServer() : undefined}
            verifying={verifying}
            verification={verification}
          />
        </div>
      </div>
    </PageContainer>
  );
}

export function SearchStudioPage() {
  const org = useCurrentOrg();
  const { profileId } = useParams();

  const profileQuery = useQuery({
    queryKey: ['search-profile', org.id, profileId],
    enabled: Boolean(profileId),
    queryFn: async () => {
      const { data, error } = await getSupabase()
        .schema('workos').from('search_profiles')
        .select('*')
        .eq('id', profileId!)
        .eq('org_id', org.id)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  if (profileQuery.isLoading) {
    return (
      <PageContainer>
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-96" />
      </PageContainer>
    );
  }

  if (profileQuery.isError || !profileQuery.data) {
    return (
      <PageContainer>
        <InlineAlert tone="danger" title="Search profile not found">
          This profile does not exist in your organization.
        </InlineAlert>
        <Button asChild variant="secondary">
          <Link to={`/${org.slug}/hunt`}>
            <ArrowLeft className="h-4 w-4" aria-hidden />
            Back to Hunt
          </Link>
        </Button>
      </PageContainer>
    );
  }

  return <StudioEditor key={profileQuery.data.id} profile={profileQuery.data} org={org} />;
}
