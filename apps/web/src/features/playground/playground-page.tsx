import { useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Check, Copy, FlaskConical, Share2 } from 'lucide-react';
import { classifyJob, scoreJob, searchProfileConfigSchema } from '@workos/core';
import { useCurrentOrg } from '@/app/use-current-org';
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
import { ClassificationResultView } from '@/features/hunt/components/classification-result';

const PRESETS = [
  {
    label: 'Customer Success',
    title: 'Customer Success Manager',
    location: 'Remote — EMEA',
    body: 'Own onboarding, renewals, and QBRs for enterprise accounts. Partner with support and product to improve adoption and retention.',
  },
  {
    label: 'Support Engineer',
    title: 'Customer Support Engineer',
    location: 'Remote — Worldwide',
    body: 'Debug API issues, reproduce bugs, and write clear replies in Zendesk. Work with engineering on incidents and escalations.',
  },
  {
    label: 'Senior role',
    title: 'Senior Customer Success Manager',
    location: 'Remote — EMEA',
    body: 'Lead enterprise renewals and executive QBRs. Mentor junior CSMs.',
  },
  {
    label: 'Onsite / excluded',
    title: 'Field Service Technician',
    location: 'Onsite — Lagos, Nigeria',
    body: 'Repair and maintain equipment at customer sites. Requires daily travel.',
  },
] as const;

export function PlaygroundPage() {
  const org = useCurrentOrg();
  const { orgSlug } = useParams();
  const [params, setParams] = useSearchParams();
  const [profileId, setProfileId] = useState(params.get('profile') ?? '');
  const [title, setTitle] = useState(params.get('title') ?? PRESETS[0].title);
  const [location, setLocation] = useState(params.get('location') ?? PRESETS[0].location);
  const [body, setBody] = useState(params.get('body') ?? PRESETS[0].body);
  const [copied, setCopied] = useState(false);

  const profilesQuery = useQuery({
    queryKey: ['search-profiles', org.id],
    queryFn: async () => {
      const { data, error } = await getSupabase()
        .schema('workos').from('search_profiles')
        .select('*')
        .eq('org_id', org.id)
        .order('created_at', { ascending: true });
      if (error) throw error;
      return data ?? [];
    },
  });

  const profiles = profilesQuery.data ?? [];
  const selected = profiles.find((profile) => profile.id === profileId) ?? profiles[0];
  const parsed = useMemo(
    () => (selected ? searchProfileConfigSchema.safeParse(selected.config) : null),
    [selected],
  );

  const result = useMemo(() => {
    if (!parsed?.success) return null;
    const classification = classifyJob({
      config: parsed.data,
      title,
      body,
      location,
    });
    const score = scoreJob({
      config: parsed.data,
      job: { title, body, location },
    });
    return { classification, score };
  }, [parsed, title, body, location]);

  const share = async () => {
    if (!selected) return;
    const next = new URLSearchParams({
      profile: selected.id,
      title,
      location,
      body,
    });
    setParams(next, { replace: true });
    const url = `${window.location.origin}/${orgSlug ?? org.slug}/playground?${next.toString()}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard may be unavailable; the URL is already in the address bar.
    }
  };

  return (
    <PageContainer>
      <PageHeader
        title="Playground"
        description="Paste a listing and inspect exactly why it matches or is rejected. Share the link to make the case."
        meta={<Badge tone="info">deterministic</Badge>}
        actions={
          <>
            <Button asChild variant="ghost" size="sm">
              <Link to={`/${org.slug}/hunt`}>
                <ArrowLeft className="h-4 w-4" aria-hidden />
                Hunt
              </Link>
            </Button>
            <Button type="button" variant="secondary" size="sm" onClick={() => void share()} disabled={!selected}>
              {copied ? <Check className="h-4 w-4" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
              {copied ? 'Copied link' : 'Share'}
            </Button>
          </>
        }
      />

      {profilesQuery.isLoading ? (
        <Skeleton className="h-96" />
      ) : profilesQuery.isError ? (
        <InlineAlert tone="danger" title="Could not load profiles">
          {profilesQuery.error instanceof Error ? profilesQuery.error.message : 'Unknown error'}
        </InlineAlert>
      ) : profiles.length === 0 ? (
        <EmptyState
          icon={FlaskConical}
          title="Create a search profile first"
          description="The playground uses a profile's directions, filters, and weights."
          action={
            <Button asChild variant="primary">
              <Link to={`/${org.slug}/hunt`}>Go to Hunt</Link>
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-[1fr_1.1fr]">
          <Card className="h-fit p-4">
            <FormField label="Search profile" htmlFor="playground-profile">
              <Select
                id="playground-profile"
                value={selected?.id ?? ''}
                onChange={(event) => setProfileId(event.target.value)}
              >
                {profiles.map((profile) => (
                  <option key={profile.id} value={profile.id}>
                    {profile.name} (v{profile.version})
                  </option>
                ))}
              </Select>
            </FormField>

            <div className="mt-3 flex flex-wrap gap-1.5">
              {PRESETS.map((preset) => (
                <Button
                  key={preset.label}
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setTitle(preset.title);
                    setLocation(preset.location);
                    setBody(preset.body);
                  }}
                >
                  {preset.label}
                </Button>
              ))}
            </div>

            <div className="mt-4 space-y-3">
              <FormField label="Job title" htmlFor="playground-title">
                <Input id="playground-title" value={title} onChange={(event) => setTitle(event.target.value)} />
              </FormField>
              <FormField label="Location" htmlFor="playground-location">
                <Input
                  id="playground-location"
                  value={location}
                  onChange={(event) => setLocation(event.target.value)}
                />
              </FormField>
              <FormField label="Description" htmlFor="playground-body">
                <Textarea
                  id="playground-body"
                  value={body}
                  onChange={(event) => setBody(event.target.value)}
                  rows={6}
                />
              </FormField>
            </div>

            <div className="mt-4 flex items-center gap-2 text-[11px] text-muted">
              <Share2 className="h-3.5 w-3.5" aria-hidden />
              Share encodes this listing and the selected profile in the URL.
            </div>
          </Card>

          <Card className="h-fit p-4">
            <div className="flex items-center gap-2">
              <FlaskConical className="h-4 w-4 text-accent" aria-hidden />
              <h2 className="text-sm font-semibold">Classification</h2>
              {selected ? <Badge tone="neutral">{selected.name}</Badge> : null}
            </div>

            {!parsed?.success ? (
              <InlineAlert tone="danger" title="This profile config is invalid" className="mt-3">
                Open the Studio to fix it before testing.
              </InlineAlert>
            ) : result ? (
              <div className="mt-3">
                <ClassificationResultView classification={result.classification} score={result.score} />
              </div>
            ) : null}
          </Card>
        </div>
      )}
    </PageContainer>
  );
}
