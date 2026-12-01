import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Briefcase, FlaskConical, Plus, SlidersHorizontal } from 'lucide-react';
import {
  COMMON_DIRECTIONS,
  DEFAULT_SEARCH_PROFILE_TEMPLATE_KEY,
  SEARCH_PROFILE_TEMPLATES,
  jobTitlesForDirection,
  searchProfileConfigSchema,
  searchProfileTemplateConfig,
  type JobTitleConfig,
  type SearchProfileTemplateKey,
} from '@workos/core';
import type { Json } from '@workos/db';
import { useCurrentOrg } from '@/app/use-current-org';
import { useAuth } from '@/app/auth';
import { useActiveCareerProfile } from '@/app/career-profile';
import { getSupabase } from '@/lib/supabase/client';
import { PageContainer } from '@/app/app-shell';
import { PageHeader } from '@/components/ui/page-header';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { InlineAlert } from '@/components/ui/inline-alert';
import { Dialog, DialogContent, DialogFooter, DialogHeader } from '@/components/ui/dialog';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { SingleSelect, type DropdownOption } from '@/components/ui/dropdown';
import { JobTitlesEditor } from './components/job-titles-editor';
import { Skeleton } from '@/components/ui/skeleton';

type TemplateChoice = SearchProfileTemplateKey | 'none';

export function HuntPage() {
  const org = useCurrentOrg();
  const { user } = useAuth();
  const { profile: careerProfile, loading: careerLoading } = useActiveCareerProfile(org.id);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [creating, setCreating] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const initialTemplate = SEARCH_PROFILE_TEMPLATES.find((template) => template.key === DEFAULT_SEARCH_PROFILE_TEMPLATE_KEY) ?? SEARCH_PROFILE_TEMPLATES[0]!;
  const initialDirection = initialTemplate.config.directions[0]!;
  const [newName, setNewName] = useState(initialDirection.label);
  const [nameTouched, setNameTouched] = useState(false);
  const [templateKey, setTemplateKey] = useState<TemplateChoice>(DEFAULT_SEARCH_PROFILE_TEMPLATE_KEY);
  const [directionKey, setDirectionKey] = useState<string>(initialDirection.key);
  const [jobTitles, setJobTitles] = useState<JobTitleConfig[]>(() => jobTitlesForDirection(initialDirection));
  const [error, setError] = useState<string | null>(null);

  const profilesQuery = useQuery({
    queryKey: ['search-profiles', org.id, careerProfile?.id],
    enabled: Boolean(careerProfile),
    queryFn: async () => {
      const { data, error: queryError } = await getSupabase()
        .schema('workos').from('search_profiles')
        .select('*')
        .eq('org_id', org.id)
        .eq('career_profile_id', careerProfile!.id)
        .order('created_at', { ascending: false });
      if (queryError) throw queryError;
      return data ?? [];
    },
  });

  const selectedTemplate =
    templateKey === 'none'
      ? null
      : SEARCH_PROFILE_TEMPLATES.find((template) => template.key === templateKey) ?? SEARCH_PROFILE_TEMPLATES[0]!;
  const directionOptions = selectedTemplate ? selectedTemplate.config.directions : COMMON_DIRECTIONS;
  const selectedDirection = directionOptions.find((direction) => direction.key === directionKey) ?? directionOptions[0]!;
  const templateDescription = selectedTemplate?.description ?? 'Browse the full catalog of common technical directions.';

  const openCreateDialog = () => {
    const direction = initialDirection;
    setNewName(direction.label);
    setNameTouched(false);
    setTemplateKey(DEFAULT_SEARCH_PROFILE_TEMPLATE_KEY);
    setDirectionKey(direction.key);
    setJobTitles(jobTitlesForDirection(direction));
    setError(null);
    setCreateOpen(true);
  };

  const changeTemplate = (key: TemplateChoice) => {
    const nextOptions = key === 'none'
      ? COMMON_DIRECTIONS
      : (SEARCH_PROFILE_TEMPLATES.find((template) => template.key === key) ?? SEARCH_PROFILE_TEMPLATES[0]!).config.directions;
    const direction = nextOptions[0]!;
    setTemplateKey(key);
    setDirectionKey(direction.key);
    setJobTitles(jobTitlesForDirection(direction));
    if (!nameTouched) setNewName(direction.label);
  };

  const changeDirection = (key: string) => {
    const direction = directionOptions.find((item) => item.key === key) ?? directionOptions[0]!;
    setDirectionKey(direction.key);
    setJobTitles(jobTitlesForDirection(direction));
    if (!nameTouched) setNewName(direction.label);
  };

  const createProfile = async () => {
    if (!user) return;
    setCreating(true);
    setError(null);
    try {
      const supabase = getSupabase();
      let careerProfileId = careerProfile?.id;

      if (!careerProfileId) {
        const { data, error: careerError } = await supabase
          .schema('workos').from('career_profiles')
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
        .schema('workos').from('search_profiles')
        .insert({
          org_id: org.id,
          career_profile_id: careerProfileId,
          name: newName.trim() || selectedDirection.label,
          description: selectedTemplate?.description ?? `Search profile for ${selectedDirection.label}.`,
          config: searchProfileConfigSchema.parse({
            ...searchProfileTemplateConfig(selectedTemplate?.key ?? DEFAULT_SEARCH_PROFILE_TEMPLATE_KEY),
            directions: [
              {
                ...selectedDirection,
                titleKeywords: jobTitles.map((item) => item.keyword.trim()).filter(Boolean),
                jobTitles: jobTitles
                  .map((item) => ({ keyword: item.keyword.trim(), seniority: item.seniority }))
                  .filter((item) => item.keyword),
              },
            ],
            seniority: { include: [], exclude: [], customPatterns: [] },
          }) as unknown as NonNullable<Json>,
          active: false,
          created_by: user.id,
        })
        .select('id')
        .single();
      if (profileError) throw profileError;

      await queryClient.invalidateQueries({ queryKey: ['search-profiles', org.id] });
      await queryClient.invalidateQueries({ queryKey: ['career-profiles', org.id] });
      setCreateOpen(false);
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
            <Button variant="primary" onClick={openCreateDialog} loading={creating} disabled={careerLoading}>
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
          description="Create a paused starter profile, review the template, then activate it."
          action={
            <Button variant="primary" onClick={openCreateDialog} loading={creating} disabled={careerLoading}>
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
            const seniorityLevels = parsed.success
              ? [...new Set([
                  ...parsed.data.seniority.include,
                  ...parsed.data.directions.flatMap((direction) =>
                    direction.jobTitles.flatMap((jobTitle) => jobTitle.seniority),
                  ),
                ])]
              : [];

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
                    {seniorityLevels.length > 0
                      ? `seniority: ${seniorityLevels.join(', ')}`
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
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent size="md">
          <DialogHeader
            title="New search profile"
            description="One direction per profile. Job titles are scrape keywords; add several and give each its own seniority filter."
          />
          <div className="space-y-3">
            <div className="rounded-card border border-border bg-surface-2 p-3 text-xs text-muted">
              <div className="font-medium text-fg">Guidelines</div>
              <ul className="mt-1.5 list-disc space-y-1 pl-4">
                <li>Choose one direction for this profile. Pick None to browse the full catalog.</li>
                <li>Job titles are keywords used for scrapes and title matching.</li>
                <li>Add multiple job titles; each can allow different seniority levels.</li>
                <li>The profile starts paused. Activate it after reviewing the config.</li>
              </ul>
            </div>
            <FormField label="Profile name" htmlFor="new-search-name" hint="Defaults to the selected direction name.">
              <Input
                id="new-search-name"
                value={newName}
                onChange={(event) => {
                  setNameTouched(true);
                  setNewName(event.target.value);
                }}
                placeholder={selectedDirection.label}
                maxLength={120}
              />
            </FormField>
            <div className="grid gap-3 sm:grid-cols-2">
              <FormField label="Template" htmlFor="new-search-template">
                <SingleSelect
                  value={templateKey}
                  options={[
                    ...SEARCH_PROFILE_TEMPLATES.map<DropdownOption<TemplateChoice>>((template) => ({
                      value: template.key,
                      label: template.name,
                      description: template.description,
                    })),
                    {
                      value: 'none',
                      label: 'None',
                      description: 'Browse the full catalog of common technical directions.',
                    },
                  ]}
                  onChange={changeTemplate}
                  ariaLabel="Search profile template"
                />
              </FormField>
              <FormField label="Direction" htmlFor="new-search-direction">
                <SingleSelect
                  value={selectedDirection.key}
                  options={directionOptions.map<DropdownOption<string>>((direction) => ({
                    value: direction.key,
                    label: direction.label,
                  }))}
                  onChange={changeDirection}
                  ariaLabel="Search profile direction"
                />
              </FormField>
            </div>
            <FormField
              label="Job titles"
              htmlFor="new-search-job-titles"
              hint="These are scrape keywords. Each row is matched against listing titles."
            >
              <JobTitlesEditor jobTitles={jobTitles} onChange={setJobTitles} />
            </FormField>
            <div className="rounded-card border border-border bg-surface-2 p-3 text-xs text-muted">
              <div className="font-medium text-fg">{selectedTemplate ? `${selectedTemplate.name} · ` : ''}{selectedDirection.label}</div>
              <p className="mt-1">{templateDescription}</p>
            </div>
            <p className="text-xs text-muted">
              New profiles are created paused. Activate one only after reviewing its directions, job titles, and filters.
              {!careerProfile ? ' A career profile will be created if none exists.' : ''}
            </p>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={() => void createProfile()}
              loading={creating}
              disabled={!jobTitles.some((item) => item.keyword.trim())}
            >
              Create paused profile
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageContainer>
  );
}
