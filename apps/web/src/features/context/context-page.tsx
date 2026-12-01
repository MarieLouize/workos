import { useMemo, useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Briefcase,
  CheckCircle2,
  Database,
  Edit3,
  FileText,
  Plus,
  ShieldCheck,
  Trash2,
  UserRound,
} from 'lucide-react';
import type { CareerProfileRow, ContextFactRow, Json } from '@workos/db';
import { useCurrentOrg } from '@/app/use-current-org';
import { useAuth } from '@/app/auth';
import { useActiveCareerProfile } from '@/app/career-profile';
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
import { Dialog, DialogContent, DialogFooter, DialogHeader, ConfirmDialog } from '@/components/ui/dialog';
import { cn } from '@/lib/cn';
import { ContextImportCard } from './context-import-card';

const FACT_KINDS = [
  'skill',
  'experience',
  'metric',
  'project',
  'education',
  'preference',
  'constraint',
  'voice',
] as const;

type FactKind = (typeof FACT_KINDS)[number];

const TABS = [
  { key: 'profile', label: 'Profile', icon: UserRound },
  { key: 'evidence', label: 'Evidence', icon: Database },
  { key: 'publishing', label: 'Positioning', icon: FileText },
  { key: 'applications', label: 'Applications', icon: Briefcase },
] as const;

type TabKey = (typeof TABS)[number]['key'];

const TAB_DESCRIPTIONS: Record<TabKey, string> = {
  profile: 'Identity, links, availability, and career defaults used across the workspace.',
  evidence: 'Verified facts and proof used to ground generated artifacts, applications, and claims.',
  publishing: 'How you want to be understood: audience, thesis, pillars, guardrails, platforms, cadence, and voice samples.',
  applications: 'Application defaults, stage tracking, and recurring job-search operating details.',
};

function record(value: Json | null | undefined): Record<string, string> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const out: Record<string, string> = {};
  for (const [key, entry] of Object.entries(value)) {
    if (typeof entry === 'string') out[key] = entry;
    else if (typeof entry === 'number' || typeof entry === 'boolean') out[key] = String(entry);
    else if (Array.isArray(entry)) {
      out[key] = entry.filter((item): item is string => typeof item === 'string').join(', ');
    }
  }
  return out;
}

function textValue(value: Json): string {
  if (typeof value === 'string') return value;
  if (value === null) return '';
  if (typeof value === 'object') {
    const recordValue = value as Record<string, Json | undefined>;
    if (typeof recordValue.text === 'string') return recordValue.text;
  }
  return JSON.stringify(value);
}

function splitList(value: string): string[] {
  return value.split(',').map((item) => item.trim()).filter(Boolean);
}

interface FactForm {
  id?: string;
  kind: FactKind;
  key: string;
  value: string;
  evidence: string;
  sourceUrl: string;
  verified: boolean;
}

const emptyFact = (kind: FactKind = 'skill'): FactForm => ({
  kind,
  key: '',
  value: '',
  evidence: '',
  sourceUrl: '',
  verified: false,
});

function ProfileTab({ org, profile }: { org: ReturnType<typeof useCurrentOrg>; profile: CareerProfileRow }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const links = record(profile.links);
  const [form, setForm] = useState({
    name: profile.name,
    kind: profile.kind,
    headline: profile.headline ?? '',
    summary: profile.summary ?? '',
    email: profile.email ?? '',
    phone: profile.phone ?? '',
    pronouns: profile.pronouns ?? '',
    location: profile.location ?? '',
    timezone: profile.timezone,
    workAuthorization: profile.work_authorization ?? '',
    availability: profile.availability ?? '',
    noticePeriod: profile.notice_period ?? '',
    salaryMin: profile.salary_min?.toString() ?? '',
    salaryCurrency: profile.salary_currency ?? 'USD',
    remotePreference: profile.remote_preference ?? 'remote',
    linkedin: links.linkedin ?? '',
    github: links.github ?? '',
    portfolio: links.portfolio ?? '',
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!user) return;
    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      const { error: updateError } = await getSupabase()
        .schema('workos').from('career_profiles')
        .update({
          name: form.name.trim(),
          kind: form.kind,
          headline: form.headline.trim() || null,
          summary: form.summary.trim() || null,
          email: form.email.trim() || null,
          phone: form.phone.trim() || null,
          pronouns: form.pronouns.trim() || null,
          location: form.location.trim() || null,
          timezone: form.timezone.trim() || 'UTC',
          work_authorization: form.workAuthorization.trim() || null,
          availability: form.availability.trim() || null,
          notice_period: form.noticePeriod.trim() || null,
          salary_min: form.salaryMin ? Number(form.salaryMin) : null,
          salary_currency: form.salaryCurrency,
          remote_preference: form.remotePreference as 'remote' | 'hybrid' | 'onsite' | 'flexible',
          links: {
            linkedin: form.linkedin.trim(),
            github: form.github.trim(),
            portfolio: form.portfolio.trim(),
          } as unknown as NonNullable<Json>,
        })
        .eq('id', profile.id)
        .eq('org_id', org.id);
      if (updateError) throw updateError;
      await queryClient.invalidateQueries({ queryKey: ['career-profiles', org.id] });
      setSuccess('Profile saved.');
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Could not save profile');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className="space-y-4" onSubmit={save}>
      {error ? <InlineAlert tone="danger" title="Could not save profile">{error}</InlineAlert> : null}
      {success ? <InlineAlert tone="success" title="Saved">{success}</InlineAlert> : null}

      <Card className="p-5">
        <h2 className="text-sm font-semibold">Identity</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <FormField label="Profile name" htmlFor="profile-name" required>
            <Input id="profile-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          </FormField>
          <FormField label="Profile type" htmlFor="profile-kind" required>
            <Select id="profile-kind" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value as typeof form.kind })}>
              <option value="personal">Personal</option>
              <option value="brand">Brand</option>
              <option value="client">Client</option>
            </Select>
          </FormField>
          <FormField label="Headline" htmlFor="profile-headline" className="sm:col-span-2">
            <Input id="profile-headline" value={form.headline} onChange={(e) => setForm({ ...form, headline: e.target.value })} placeholder="Technical operations and customer success" />
          </FormField>
          <FormField label="Summary" htmlFor="profile-summary" className="sm:col-span-2">
            <Textarea id="profile-summary" value={form.summary} onChange={(e) => setForm({ ...form, summary: e.target.value })} rows={3} placeholder="A short positioning statement used by generation." />
          </FormField>
          <FormField label="Email" htmlFor="profile-email">
            <Input id="profile-email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </FormField>
          <FormField label="Phone" htmlFor="profile-phone">
            <Input id="profile-phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          </FormField>
          <FormField label="Pronouns (optional)" htmlFor="profile-pronouns">
            <Input id="profile-pronouns" value={form.pronouns} onChange={(e) => setForm({ ...form, pronouns: e.target.value })} />
          </FormField>
          <FormField label="Location" htmlFor="profile-location">
            <Input id="profile-location" value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} placeholder="Remote — Nigeria" />
          </FormField>
          <FormField label="Timezone" htmlFor="profile-timezone">
            <Input id="profile-timezone" value={form.timezone} onChange={(e) => setForm({ ...form, timezone: e.target.value })} placeholder="Africa/Lagos" />
          </FormField>
          <FormField label="Work authorization" htmlFor="profile-auth">
            <Input id="profile-auth" value={form.workAuthorization} onChange={(e) => setForm({ ...form, workAuthorization: e.target.value })} />
          </FormField>
          <FormField label="Availability" htmlFor="profile-availability">
            <Input id="profile-availability" value={form.availability} onChange={(e) => setForm({ ...form, availability: e.target.value })} placeholder="Immediate" />
          </FormField>
          <FormField label="Notice period" htmlFor="profile-notice">
            <Input id="profile-notice" value={form.noticePeriod} onChange={(e) => setForm({ ...form, noticePeriod: e.target.value })} placeholder="2 weeks" />
          </FormField>
          <FormField label="Salary floor" htmlFor="profile-salary">
            <Input id="profile-salary" type="number" min={0} value={form.salaryMin} onChange={(e) => setForm({ ...form, salaryMin: e.target.value })} />
          </FormField>
          <FormField label="Currency" htmlFor="profile-currency">
            <Select id="profile-currency" value={form.salaryCurrency} onChange={(e) => setForm({ ...form, salaryCurrency: e.target.value })}>
              {['USD', 'EUR', 'GBP', 'NGN', 'CAD'].map((currency) => <option key={currency} value={currency}>{currency}</option>)}
            </Select>
          </FormField>
          <FormField label="Remote preference" htmlFor="profile-remote">
            <Select id="profile-remote" value={form.remotePreference} onChange={(e) => setForm({ ...form, remotePreference: e.target.value })}>
              <option value="remote">Remote</option>
              <option value="hybrid">Hybrid</option>
              <option value="onsite">Onsite</option>
              <option value="flexible">Flexible</option>
            </Select>
          </FormField>
        </div>
      </Card>

      <Card className="p-5">
        <h2 className="text-sm font-semibold">Links</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <FormField label="LinkedIn" htmlFor="profile-linkedin">
            <Input id="profile-linkedin" value={form.linkedin} onChange={(e) => setForm({ ...form, linkedin: e.target.value })} />
          </FormField>
          <FormField label="GitHub" htmlFor="profile-github">
            <Input id="profile-github" value={form.github} onChange={(e) => setForm({ ...form, github: e.target.value })} />
          </FormField>
          <FormField label="Portfolio" htmlFor="profile-portfolio">
            <Input id="profile-portfolio" value={form.portfolio} onChange={(e) => setForm({ ...form, portfolio: e.target.value })} />
          </FormField>
        </div>
      </Card>

      <Button type="submit" variant="primary" loading={saving}>Save profile</Button>
    </form>
  );
}

function PositioningTab({
  org,
  profile,
  facts,
  onFactsChanged,
}: {
  org: ReturnType<typeof useCurrentOrg>;
  profile: CareerProfileRow;
  facts: ContextFactRow[];
  onFactsChanged: () => Promise<void>;
}) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const context = record(profile.publishing_context);
  const [form, setForm] = useState({
    audience: context.audience ?? '',
    positioning: context.positioning ?? '',
    pillars: context.pillars ?? '',
    platforms: context.platforms ?? '',
    cadence: context.cadence ?? '',
    guardrails: context.guardrails ?? '',
  });
  const [voiceKey, setVoiceKey] = useState('');
  const [voiceBody, setVoiceBody] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const voiceFacts = facts.filter((fact) => fact.kind === 'voice');

  const save = async () => {
    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      const { error: updateError } = await getSupabase()
        .schema('workos').from('career_profiles')
        .update({
          publishing_context: {
            audience: form.audience.trim(),
            positioning: form.positioning.trim(),
            pillars: splitList(form.pillars),
            platforms: splitList(form.platforms),
            cadence: form.cadence.trim(),
            guardrails: form.guardrails.trim(),
          } as unknown as NonNullable<Json>,
        })
        .eq('id', profile.id)
        .eq('org_id', org.id);
      if (updateError) throw updateError;
      await queryClient.invalidateQueries({ queryKey: ['career-profiles', org.id] });
      setSuccess('Positioning context saved.');
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Could not save positioning context');
    } finally {
      setSaving(false);
    }
  };

  const addVoice = async () => {
    if (!voiceKey.trim() || !voiceBody.trim() || !user) return;
    setError(null);
    const { error: insertError } = await getSupabase().schema('workos').from('context_facts').insert({
      org_id: org.id,
      career_profile_id: profile.id,
      kind: 'voice',
      key: voiceKey.trim(),
      value: voiceBody.trim() as unknown as NonNullable<Json>,
      evidence: 'Pasted writing sample',
      verified: true,
      verified_by: user.id,
      verified_at: new Date().toISOString(),
      created_by: user.id,
    });
    if (insertError) setError(insertError.message);
    else {
      setVoiceKey('');
      setVoiceBody('');
      await onFactsChanged();
    }
  };

  const removeVoice = async (id: string) => {
    const { error: deleteError } = await getSupabase()
      .schema('workos').from('context_facts')
      .delete()
      .eq('id', id)
      .eq('org_id', org.id);
    if (deleteError) setError(deleteError.message);
    else await onFactsChanged();
  };

  return (
    <div className="space-y-4">
      {error ? <InlineAlert tone="danger" title="Could not save">{error}</InlineAlert> : null}
      {success ? <InlineAlert tone="success" title="Saved">{success}</InlineAlert> : null}
      <Card className="p-5">
        <h2 className="text-sm font-semibold">Audience and positioning</h2>
        <p className="mt-1 text-xs text-muted">
          This is the positioning used by generation and outreach: who you serve, what you stand for, and what you will not do.
        </p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <FormField label="Audience" htmlFor="publish-audience" className="sm:col-span-2">
            <Textarea id="publish-audience" value={form.audience} onChange={(e) => setForm({ ...form, audience: e.target.value })} rows={2} placeholder="Who is this for and what do they care about?" />
          </FormField>
          <FormField label="Positioning / thesis" htmlFor="publish-thesis" className="sm:col-span-2">
            <Textarea id="publish-thesis" value={form.positioning} onChange={(e) => setForm({ ...form, positioning: e.target.value })} rows={2} />
          </FormField>
          <FormField label="Pillars" htmlFor="publish-pillars" hint="Comma-separated, e.g. support ops, proof, AI QA">
            <Input id="publish-pillars" value={form.pillars} onChange={(e) => setForm({ ...form, pillars: e.target.value })} />
          </FormField>
          <FormField label="Platforms" htmlFor="publish-platforms" hint="Comma-separated">
            <Input id="publish-platforms" value={form.platforms} onChange={(e) => setForm({ ...form, platforms: e.target.value })} />
          </FormField>
          <FormField label="Cadence" htmlFor="publish-cadence">
            <Input id="publish-cadence" value={form.cadence} onChange={(e) => setForm({ ...form, cadence: e.target.value })} placeholder="3 posts per week" />
          </FormField>
          <FormField label="Guardrails" htmlFor="publish-guardrails">
            <Input id="publish-guardrails" value={form.guardrails} onChange={(e) => setForm({ ...form, guardrails: e.target.value })} placeholder="No hype, no invented metrics" />
          </FormField>
        </div>
        <Button type="button" variant="primary" className="mt-3" onClick={() => void save()} loading={saving}>Save positioning context</Button>
      </Card>

      <Card className="p-5">
        <h2 className="text-sm font-semibold">Voice samples</h2>
        <p className="mt-1 text-xs text-muted">Paste 2–5 posts or paragraphs that sound like you. These are used as few-shot style examples.</p>
        <div className="mt-3 space-y-2">
          {voiceFacts.map((fact) => (
            <div key={fact.id} className="flex items-start justify-between gap-2 rounded-card border border-border p-2 text-[11px]">
              <div className="min-w-0">
                <div className="font-medium">{fact.key}</div>
                <p className="line-clamp-3 text-muted">{textValue(fact.value)}</p>
              </div>
              <Button variant="ghost" size="sm" aria-label="Remove voice sample" onClick={() => void removeVoice(fact.id)}>
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </div>
          ))}
          {voiceFacts.length === 0 ? <p className="text-xs text-muted">No samples yet.</p> : null}
        </div>
        <div className="mt-3 space-y-2">
          <FormField label="Sample name" htmlFor="voice-key">
            <Input id="voice-key" value={voiceKey} onChange={(e) => setVoiceKey(e.target.value)} placeholder="LinkedIn post about onboarding" />
          </FormField>
          <FormField label="Sample text" htmlFor="voice-body">
            <Textarea id="voice-body" value={voiceBody} onChange={(e) => setVoiceBody(e.target.value)} rows={4} />
          </FormField>
          <Button type="button" variant="secondary" size="sm" onClick={() => void addVoice()} disabled={!voiceKey.trim() || !voiceBody.trim()}>
            <Plus className="h-3.5 w-3.5" aria-hidden />
            Add voice sample
          </Button>
        </div>
      </Card>
    </div>
  );
}

function ApplicationsTab({ org, profile }: { org: ReturnType<typeof useCurrentOrg>; profile: CareerProfileRow }) {
  const queryClient = useQueryClient();
  const defaults = record(profile.application_defaults);
  const [form, setForm] = useState({
    sponsorship: defaults.sponsorship ?? 'prefer_not',
    relocation: defaults.relocation ?? 'case_by_case',
    startDate: defaults.start_date ?? '',
    salaryExpectation: defaults.salary_expectation ?? '',
    referral: defaults.referral ?? '',
    custom: defaults.custom ?? '',
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const save = async () => {
    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      const { error: updateError } = await getSupabase()
        .schema('workos').from('career_profiles')
        .update({
          application_defaults: {
            sponsorship: form.sponsorship,
            relocation: form.relocation,
            start_date: form.startDate.trim(),
            salary_expectation: form.salaryExpectation.trim(),
            referral: form.referral.trim(),
            custom: form.custom.trim(),
          } as unknown as NonNullable<Json>,
        })
        .eq('id', profile.id)
        .eq('org_id', org.id);
      if (updateError) throw updateError;
      await queryClient.invalidateQueries({ queryKey: ['career-profiles', org.id] });
      setSuccess('Application defaults saved.');
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Could not save defaults');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card className="p-5">
      <h2 className="text-sm font-semibold">Application defaults</h2>
      <p className="mt-1 text-xs text-muted">Used when drafting screening answers and pre-filling forms. Nothing is submitted automatically.</p>
      {error ? <InlineAlert tone="danger" title="Could not save" className="mt-3">{error}</InlineAlert> : null}
      {success ? <InlineAlert tone="success" title="Saved" className="mt-3">{success}</InlineAlert> : null}
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <FormField label="Sponsorship needed" htmlFor="app-sponsorship">
          <Select id="app-sponsorship" value={form.sponsorship} onChange={(e) => setForm({ ...form, sponsorship: e.target.value })}>
            <option value="prefer_not">Prefer not to say</option>
            <option value="no">No</option>
            <option value="yes">Yes</option>
          </Select>
        </FormField>
        <FormField label="Relocation" htmlFor="app-relocation">
          <Select id="app-relocation" value={form.relocation} onChange={(e) => setForm({ ...form, relocation: e.target.value })}>
            <option value="case_by_case">Case by case</option>
            <option value="no">No</option>
            <option value="yes">Yes</option>
          </Select>
        </FormField>
        <FormField label="Earliest start" htmlFor="app-start">
          <Input id="app-start" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} placeholder="Immediately / 2 weeks" />
        </FormField>
        <FormField label="Salary expectation" htmlFor="app-salary">
          <Input id="app-salary" value={form.salaryExpectation} onChange={(e) => setForm({ ...form, salaryExpectation: e.target.value })} />
        </FormField>
        <FormField label="Referral / source" htmlFor="app-referral" className="sm:col-span-2">
          <Input id="app-referral" value={form.referral} onChange={(e) => setForm({ ...form, referral: e.target.value })} />
        </FormField>
        <FormField label="Standard answer notes" htmlFor="app-custom" className="sm:col-span-2">
          <Textarea id="app-custom" value={form.custom} onChange={(e) => setForm({ ...form, custom: e.target.value })} rows={3} />
        </FormField>
      </div>
      <Button type="button" variant="primary" className="mt-3" onClick={() => void save()} loading={saving}>Save application defaults</Button>
    </Card>
  );
}

function EvidenceTab({
  org,
  profile,
  facts,
  factsQuery,
  onFactsChanged,
}: {
  org: ReturnType<typeof useCurrentOrg>;
  profile: CareerProfileRow;
  facts: ContextFactRow[];
  factsQuery: ReturnType<typeof useQuery<ContextFactRow[]>>;
  onFactsChanged: () => Promise<void>;
}) {
  const { user } = useAuth();
  const [tab, setTab] = useState<'all' | FactKind>('all');
  const [editing, setEditing] = useState<FactForm | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ContextFactRow | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const filtered = tab === 'all' ? facts : facts.filter((fact) => fact.kind === tab);

  const saveFact = async (event: FormEvent) => {
    event.preventDefault();
    if (!editing || !user) return;
    setBusy(true);
    setError(null);
    try {
      const payload = {
        kind: editing.kind,
        key: editing.key.trim(),
        value: editing.value.trim() as unknown as NonNullable<Json>,
        evidence: editing.evidence.trim() || null,
        source_url: editing.sourceUrl.trim() || null,
        verified: editing.verified,
        verified_by: editing.verified ? user.id : null,
        verified_at: editing.verified ? new Date().toISOString() : null,
      };
      if (editing.id) {
        const { error: updateError } = await getSupabase()
          .schema('workos').from('context_facts')
          .update(payload)
          .eq('id', editing.id)
          .eq('org_id', org.id);
        if (updateError) throw updateError;
      } else {
        const { error: insertError } = await getSupabase().schema('workos').from('context_facts').insert({
          ...payload,
          org_id: org.id,
          career_profile_id: profile.id,
          created_by: user.id,
        });
        if (insertError) throw insertError;
      }
      setEditing(null);
      await onFactsChanged();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Could not save fact');
    } finally {
      setBusy(false);
    }
  };

  const toggleVerified = async (fact: ContextFactRow) => {
    const next = !fact.verified;
    const { error: updateError } = await getSupabase()
      .schema('workos').from('context_facts')
      .update({
        verified: next,
        verified_by: next ? user?.id ?? null : null,
        verified_at: next ? new Date().toISOString() : null,
      })
      .eq('id', fact.id)
      .eq('org_id', org.id);
    if (updateError) setError(updateError.message);
    else await onFactsChanged();
  };

  const deleteFact = async () => {
    if (!deleteTarget) return;
    const { error: deleteError } = await getSupabase()
      .schema('workos').from('context_facts')
      .delete()
      .eq('id', deleteTarget.id)
      .eq('org_id', org.id);
    setDeleteTarget(null);
    if (deleteError) setError(deleteError.message);
    else await onFactsChanged();
  };

  if (factsQuery.isLoading) return <Skeleton className="h-64" />;
  if (factsQuery.isError) {
    return <InlineAlert tone="danger" title="Could not load facts">{factsQuery.error instanceof Error ? factsQuery.error.message : 'Unknown error'}</InlineAlert>;
  }

  return (
    <div className="space-y-4">
      <ContextImportCard orgId={org.id} careerProfileId={profile.id} existingFacts={facts} />
      {error ? <InlineAlert tone="danger" title="Fact action failed">{error}</InlineAlert> : null}

      <Card className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Database className="h-4 w-4 text-accent" aria-hidden />
            <h2 className="text-sm font-semibold">Facts</h2>
            <Badge tone="neutral">{facts.length}</Badge>
          </div>
          <Button variant="primary" size="sm" onClick={() => setEditing(emptyFact(tab === 'all' ? 'skill' : tab))}>
            <Plus className="h-3.5 w-3.5" aria-hidden />
            Add fact
          </Button>
        </div>

        <div className="mt-3 flex flex-wrap gap-1">
          {(['all', ...FACT_KINDS] as const).map((kind) => (
            <button
              key={kind}
              type="button"
              onClick={() => setTab(kind)}
              className={cn(
                'rounded-full border px-2.5 py-1 text-[11px] font-medium capitalize',
                tab === kind ? 'border-accent/40 bg-accent/10 text-accent' : 'border-border bg-surface-2 text-muted',
              )}
            >
              {kind === 'all' ? 'All' : kind}
              {kind !== 'all' ? ` ${facts.filter((fact) => fact.kind === kind).length}` : ''}
            </button>
          ))}
        </div>

        <div className="mt-3 space-y-2">
          {filtered.length === 0 ? (
            <p className="rounded-card border border-dashed border-border p-6 text-center text-sm text-muted">
              No facts in this category. Add one or import a resume.
            </p>
          ) : (
            filtered.map((fact) => (
              <div key={fact.id} className="rounded-card border border-border p-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone="neutral">{fact.kind}</Badge>
                      <span className="text-sm font-medium">{fact.key}</span>
                      {fact.verified ? <Badge tone="success"><ShieldCheck className="h-3 w-3" aria-hidden /> verified</Badge> : <Badge tone="warning">unverified</Badge>}
                    </div>
                    <p className="mt-1 whitespace-pre-wrap break-words text-xs text-muted">{textValue(fact.value)}</p>
                    {fact.evidence ? <p className="mt-1 text-[10px] text-muted">Evidence: {fact.evidence}</p> : null}
                    {fact.source_url ? (
                      <a href={fact.source_url} target="_blank" rel="noreferrer" className="text-[10px] underline">
                        Source
                      </a>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-1">
                    <Button variant="ghost" size="sm" onClick={() => void toggleVerified(fact)}>
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
                      {fact.verified ? 'Unverify' : 'Verify'}
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        setEditing({
                          id: fact.id,
                          kind: fact.kind,
                          key: fact.key,
                          value: textValue(fact.value),
                          evidence: fact.evidence ?? '',
                          sourceUrl: fact.source_url ?? '',
                          verified: fact.verified,
                        })
                      }
                    >
                      <Edit3 className="h-3.5 w-3.5" aria-hidden />
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => setDeleteTarget(fact)} aria-label="Delete fact">
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </Card>

      <Dialog open={Boolean(editing)} onOpenChange={(open) => { if (!open) setEditing(null); }}>
        <DialogContent size="lg">
          {editing ? (
            <form onSubmit={saveFact}>
              <DialogHeader title={editing.id ? 'Edit fact' : 'Add fact'} description="Evidence is what makes generated claims safe." />
              <div className="space-y-3">
                <FormField label="Kind" htmlFor="fact-kind" required>
                  <Select id="fact-kind" value={editing.kind} onChange={(e) => setEditing({ ...editing, kind: e.target.value as FactKind })}>
                    {FACT_KINDS.map((kind) => <option key={kind} value={kind}>{kind}</option>)}
                  </Select>
                </FormField>
                <FormField label="Key" htmlFor="fact-key" required>
                  <Input id="fact-key" value={editing.key} onChange={(e) => setEditing({ ...editing, key: e.target.value })} required maxLength={160} />
                </FormField>
                <FormField label="Value" htmlFor="fact-value" required>
                  <Textarea id="fact-value" value={editing.value} onChange={(e) => setEditing({ ...editing, value: e.target.value })} rows={4} required />
                </FormField>
                <FormField label="Evidence" htmlFor="fact-evidence" hint="A concrete description or proof reference.">
                  <Input id="fact-evidence" value={editing.evidence} onChange={(e) => setEditing({ ...editing, evidence: e.target.value })} />
                </FormField>
                <FormField label="Source URL" htmlFor="fact-source">
                  <Input id="fact-source" value={editing.sourceUrl} onChange={(e) => setEditing({ ...editing, sourceUrl: e.target.value })} placeholder="https://…" />
                </FormField>
                <label className="flex items-center gap-2 text-xs text-muted">
                  <input type="checkbox" className="h-4 w-4" checked={editing.verified} onChange={(e) => setEditing({ ...editing, verified: e.target.checked })} />
                  Verified — safe to cite in artifacts
                </label>
              </div>
              <DialogFooter>
                <Button type="button" variant="ghost" onClick={() => setEditing(null)}>Cancel</Button>
                <Button type="submit" variant="primary" loading={busy} disabled={!editing.key.trim() || !editing.value.trim()}>Save fact</Button>
              </DialogFooter>
            </form>
          ) : null}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => { if (!open) setDeleteTarget(null); }}
        title="Delete fact"
        description={deleteTarget ? `Delete “${deleteTarget.key}”? Artifacts citing it will lose that citation.` : undefined}
        confirmLabel="Delete"
        destructive
        onConfirm={() => void deleteFact()}
      />
    </div>
  );
}

function ContextWorkspace({ org, profile }: { org: ReturnType<typeof useCurrentOrg>; profile: CareerProfileRow }) {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<TabKey>('profile');
  const factsQuery = useQuery<ContextFactRow[]>({
    queryKey: ['context-facts', org.id, profile.id],
    queryFn: async () => {
      const { data, error } = await getSupabase()
        .schema('workos').from('context_facts')
        .select('*')
        .eq('org_id', org.id)
        .eq('career_profile_id', profile.id)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });
  const facts = factsQuery.data ?? [];

  const refreshFacts = async () => {
    await queryClient.invalidateQueries({ queryKey: ['context-facts', org.id, profile.id] });
    await queryClient.invalidateQueries({ queryKey: ['today-counts', org.id] });
    await queryClient.invalidateQueries({ queryKey: ['career-profiles', org.id] });
  };

  if (factsQuery.isLoading) return <Skeleton className="h-64" />;

  return (
    <>
      <div className="flex flex-wrap gap-1 rounded-input border border-border bg-surface-2 p-1">
        {TABS.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className={cn(
                'flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium',
                tab === item.key ? 'bg-surface text-fg' : 'text-muted hover:text-fg',
              )}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden />
              {item.label}
            </button>
          );
        })}
      </div>

      <p className="-mt-2 text-xs text-muted">{TAB_DESCRIPTIONS[tab]}</p>

      {tab === 'profile' ? <ProfileTab org={org} profile={profile} /> : null}
      {tab === 'evidence' ? (
        <EvidenceTab org={org} profile={profile} facts={facts} factsQuery={factsQuery} onFactsChanged={refreshFacts} />
      ) : null}
      {tab === 'publishing' ? (
        <PositioningTab org={org} profile={profile} facts={facts} onFactsChanged={refreshFacts} />
      ) : null}
      {tab === 'applications' ? <ApplicationsTab org={org} profile={profile} /> : null}
    </>
  );
}

export function ContextPage() {
  const org = useCurrentOrg();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { profile, loading } = useActiveCareerProfile(org.id);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const createProfile = async () => {
    if (!user) return;
    setCreating(true);
    setError(null);
    try {
      const { error: insertError } = await getSupabase().schema('workos').from('career_profiles').insert({
        org_id: org.id,
        name: 'My career',
        kind: 'personal',
        owner_user_id: user.id,
      });
      if (insertError) throw insertError;
      await queryClient.invalidateQueries({ queryKey: ['career-profiles', org.id] });
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : 'Could not create profile');
    } finally {
      setCreating(false);
    }
  };

  return (
    <PageContainer>
      <PageHeader
        title="Context"
        description="The evidence and positioning behind generated artifacts, applications, and content."
        meta={<Badge tone="info">{profile ? profile.name : 'no profile'}</Badge>}
        actions={
          <Button asChild variant="ghost" size="sm">
            <a href={`/${org.slug}/settings`}>Settings</a>
          </Button>
        }
      />
      {error ? <InlineAlert tone="danger" title="Could not create profile">{error}</InlineAlert> : null}
      {loading ? (
        <Skeleton className="h-64" />
      ) : !profile ? (
        <EmptyState
          icon={UserRound}
          title="Create a career profile"
          description="A profile holds your identity, evidence, publishing voice, and application defaults."
          action={<Button variant="primary" loading={creating} onClick={() => void createProfile()}>Create profile</Button>}
        />
      ) : (
        <ContextWorkspace key={profile.id} org={org} profile={profile} />
      )}
    </PageContainer>
  );
}
