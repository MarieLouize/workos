import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Briefcase, FlaskConical, Plus, SlidersHorizontal } from 'lucide-react';
import { searchProfileConfigSchema, defaultSearchProfileConfig } from '@workos/core';
import type { Json } from '@workos/db';
import { useCurrentOrg } from '@/app/use-current-org';
import { useAuth } from '@/app/auth';
import { getSupabase } from '@/lib/supabase/client';
import { PageContainer } from '@/app/app-shell';
import { PageHeader } from '@/components/ui/page-header';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { InlineAlert } from '@/components/ui/inline-alert';
import { Skeleton } from '@/components/ui/skeleton';

export function HuntPage() {
  const org = useCurrentOrg();
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const profilesQuery = useQuery({
    queryKey: ['search-profiles', org.id],
    queryFn: async () => {
      const { data, error: queryError } = await getSupabase()
        .from('search_profiles')
        .select('*')
        .eq('org_id', org.id)
        .order('created_at', { ascending: false });
      if (queryError) throw queryError;
      return data ?? [];
    },
  });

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

  const createProfile = async () => {
    if (!user) return;
    setCreating(true);
    setError(null);
    try {
      const supabase = getSupabase();
      let careerProfileId = careerQuery.data?.[0]?.id;

      if (!careerProfileId) {
        const { data, error: careerError } = await supabase
          .from('career_profiles')
          .insert({
            org_id: org.id,
            name: `${org.name} career`,
            kind: 'personal',
            owner_user_id: user.id,
          })
          .select('id')
          .single();
        if (careerError) throw careerError;
        careerProfileId = data.id;
      }

      const { data, error: profileError } = await supabase
        .from('search_profiles')
        .insert({
          org_id: org.id,
          career_profile_id: careerProfileId,
          name: `Search ${new Date().toLocaleDateString()}`,
          description: 'Edit directions, seniority, sources, and scoring in Search Studio.',
          config: defaultSearchProfileConfig() as unknown as Json,
          created_by: user.id,
        })
        .select('id')
        .single();
      if (profileError) throw profileError;

      await queryClient.invalidateQueries({ queryKey: ['search-profiles', org.id] });
      await queryClient.invalidateQueries({ queryKey: ['career-profiles', org.id] });
      navigate(`/${org.slug}/hunt/profiles/${data.id}`);
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : 'Could not create search profile');
    } finally {
      setCreating(false);
    }
  };

  const profiles = profilesQuery.data ?? [];

  return (
    <PageContainer>
      <PageHeader
        title="Hunt"
        description="Search profiles are editable data. Classification and scoring use the same shared core in the browser and the worker."
        actions={
          <>
            <Button asChild variant="secondary">
              <Link to={`/${org.slug}/playground`}>
                <FlaskConical className="h-4 w-4" aria-hidden />
                Playground
              </Link>
            </Button>
            <Button variant="primary" onClick={() => void createProfile()} loading={creating} disabled={careerQuery.isLoading}>
              <Plus className="h-4 w-4" aria-hidden />
              New search profile
            </Button>
          </>
        }
      />

      {error ? (
        <InlineAlert tone="danger" title="Could not create profile">
          {error}
        </InlineAlert>
      ) : null}

      <Card className="border-accent/30 bg-accent/5 p-4">
        <div className="flex items-start gap-3">
          <SlidersHorizontal className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden />
          <div>
            <div className="text-sm font-medium">No hardcoded directions</div>
            <p className="mt-1 text-xs text-muted">
              Each profile owns its directions, keywords, seniority include/exclude, regions, sources,
              and scoring weights. Every run snapshots that config so results stay reproducible.
            </p>
          </div>
        </div>
      </Card>

      {profilesQuery.isLoading ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <Skeleton className="h-40" />
          <Skeleton className="h-40" />
        </div>
      ) : profilesQuery.isError ? (
        <InlineAlert tone="danger" title="Could not load search profiles">
          {profilesQuery.error instanceof Error ? profilesQuery.error.message : 'Unknown error'}
        </InlineAlert>
      ) : profiles.length === 0 ? (
        <EmptyState
          icon={Briefcase}
          title="No search profiles yet"
          description="Create one to get a starter taxonomy you can edit. Nothing is locked in code."
          action={
            <Button variant="primary" onClick={() => void createProfile()} loading={creating} disabled={careerQuery.isLoading}>
              <Plus className="h-4 w-4" aria-hidden />
              Create first search
            </Button>
          }
        />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {profiles.map((profile) => {
            const parsed = searchProfileConfigSchema.safeParse(profile.config);
            const directions = parsed.success
              ? parsed.data.directions.filter((direction) => direction.enabled)
              : [];
            const seniority = parsed.success ? parsed.data.seniority : null;

            return (
              <Card key={profile.id} interactive className="flex flex-col p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="truncate text-sm font-semibold">{profile.name}</h2>
                    <p className="mt-0.5 line-clamp-2 text-xs text-muted">
                      {profile.description ?? 'No description'}
                    </p>
                  </div>
                  <Badge tone={profile.active ? 'success' : 'neutral'}>
                    {profile.active ? 'active' : 'paused'}
                  </Badge>
                </div>

                <div className="mt-3 flex flex-wrap gap-1.5">
                  {directions.slice(0, 4).map((direction) => (
                    <Badge key={direction.key} tone="info">
                      {direction.label}
                    </Badge>
                  ))}
                  {directions.length > 4 ? <Badge tone="neutral">+{directions.length - 4}</Badge> : null}
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-muted">
                  <span>v{profile.version}</span>
                  <span aria-hidden>·</span>
                  <span>
                    {seniority && seniority.include.length > 0
                      ? `seniority: ${seniority.include.join(', ')}`
                      : 'seniority: any'}
                  </span>
                  {parsed.success ? (
                    <>
                      <span aria-hidden>·</span>
                      <span>{parsed.data.sources.filter((source) => source.enabled).length} sources</span>
                    </>
                  ) : null}
                </div>

                {!parsed.success ? (
                  <InlineAlert tone="warning" title="Stored config is invalid" className="mt-3">
                    Open the studio to inspect and fix the configuration.
                  </InlineAlert>
                ) : null}

                <div className="mt-4 flex justify-end">
                  <Button asChild variant="secondary" size="sm">
                    <Link to={`/${org.slug}/hunt/profiles/${profile.id}`}>
                      Open Studio
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                    </Link>
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </PageContainer>
  );
}
