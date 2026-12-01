import { useMemo, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  FileText,
  Sparkles,
  Target,
  UserRound,
  Users,
} from 'lucide-react';
import {
  GEO_REGIONS,
  SENIORITY_LEVELS,
  parseContextText,
  searchProfileTemplateConfig,
  searchProfileTemplateForTitles,
  type ExtractedFact,
} from '@workos/core';
import type { Json } from '@workos/db';
import { useAuth } from '@/app/auth';
import { getSupabase } from '@/lib/supabase/client';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select } from '@/components/ui/select';
import { InlineAlert } from '@/components/ui/inline-alert';
import { Progress } from '@/components/ui/progress';
import { ToggleChips } from '@/features/hunt/components/keyword-chips';

const STEPS = [
  { key: 'workspace', title: 'Workspace', icon: Users },
  { key: 'identity', title: 'Identity', icon: UserRound },
  { key: 'proof', title: 'Evidence', icon: FileText },
  { key: 'targeting', title: 'Targeting', icon: Target },
  { key: 'voice', title: 'Voice', icon: Sparkles },
] as const;

const SENIORITY = SENIORITY_LEVELS.filter((level) => level !== 'unspecified');

function slugify(value: string): string {
  return value.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
}

function list(value: string): string[] {
  return value.split(',').map((item) => item.trim()).filter(Boolean);
}

export function OnboardingPage() {
  const { user, orgs, refreshOrgs } = useAuth();
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [workspaceName, setWorkspaceName] = useState('');
  const [slug, setSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [identity, setIdentity] = useState({
    name: (user?.user_metadata?.full_name as string | undefined) ?? '',
    headline: '',
    summary: '',
    email: user?.email ?? '',
    phone: '',
    location: '',
    timezone: 'UTC',
    workAuthorization: '',
    availability: 'Immediate',
    noticePeriod: '',
    salaryMin: '',
    salaryCurrency: 'USD',
    remotePreference: 'remote',
    linkedin: '',
    github: '',
    portfolio: '',
  });
  const [proofSource, setProofSource] = useState('resume');
  const [proofText, setProofText] = useState('');
  const [parsedFacts, setParsedFacts] = useState<ExtractedFact[] | null>(null);
  const [selectedFacts, setSelectedFacts] = useState<Set<number>>(new Set());
  const [targetTitles, setTargetTitles] = useState('Software Engineer, Backend Engineer');
  const [seniority, setSeniority] = useState<string[]>(['junior', 'mid', 'senior']);
  const [regions, setRegions] = useState<string[]>(['worldwide', 'emea', 'africa']);
  const [salaryMin, setSalaryMin] = useState('45000');
  const [currency, setCurrency] = useState('USD');
  const [audience, setAudience] = useState('');
  const [positioning, setPositioning] = useState('');
  const [pillars, setPillars] = useState('');
  const [voiceName, setVoiceName] = useState('Voice sample');
  const [voiceBody, setVoiceBody] = useState('');

  const effectiveSlug = useMemo(() => (slugTouched ? slug : slugify(workspaceName)), [workspaceName, slug, slugTouched]);

  if (orgs.length > 0) return <Navigate to={`/${orgs[0]!.slug}/today`} replace />;

  const parseFacts = () => {
    const facts = parseContextText(proofText, proofSource);
    setParsedFacts(facts);
    setSelectedFacts(new Set(facts.map((_, index) => index)));
    if (facts.length === 0) setError('No facts found. Try sections like Skills, Experience, Projects, Education.');
  };

  const canContinue =
    step === 0
      ? workspaceName.trim().length >= 2 && effectiveSlug.length >= 3
      : step === 1
        ? identity.name.trim().length >= 1
        : true;

  const finish = async () => {
    if (!user) return;
    setBusy(true);
    setError(null);
    try {
      const supabase = getSupabase();
      const { data: orgId, error: orgError } = await supabase.rpc('create_organization', {
        p_name: workspaceName.trim(),
        p_slug: effectiveSlug,
      });
      if (orgError) throw orgError;
      if (!orgId) throw new Error('Workspace was not created');

      const { data: career, error: profileError } = await supabase
        .schema('workos').from('career_profiles')
        .insert({
          org_id: orgId as string,
          name: identity.name.trim(),
          kind: 'personal',
          headline: identity.headline.trim() || null,
          summary: identity.summary.trim() || null,
          email: identity.email.trim() || null,
          phone: identity.phone.trim() || null,
          location: identity.location.trim() || null,
          timezone: identity.timezone.trim() || 'UTC',
          work_authorization: identity.workAuthorization.trim() || null,
          availability: identity.availability.trim() || null,
          notice_period: identity.noticePeriod.trim() || null,
          salary_min: identity.salaryMin ? Number(identity.salaryMin) : null,
          salary_currency: identity.salaryCurrency,
          remote_preference: identity.remotePreference as 'remote' | 'hybrid' | 'onsite' | 'flexible',
          links: {
            linkedin: identity.linkedin.trim(),
            github: identity.github.trim(),
            portfolio: identity.portfolio.trim(),
          } as unknown as NonNullable<Json>,
          publishing_context: {
            audience: audience.trim(),
            positioning: positioning.trim(),
            pillars: list(pillars),
            platforms: [],
            cadence: '',
            guardrails: '',
          } as unknown as NonNullable<Json>,
          owner_user_id: user.id,
        })
        .select('id')
        .single();
      if (profileError) throw profileError;

      const factsToInsert: Array<Record<string, unknown>> = [];
      for (const fact of parsedFacts ?? []) {
        if (!selectedFacts.has((parsedFacts ?? []).indexOf(fact))) continue;
        factsToInsert.push({
          org_id: orgId,
          career_profile_id: career.id,
          kind: fact.kind,
          key: fact.key,
          value: fact.value,
          evidence: fact.evidence,
          verified: false,
          created_by: user.id,
        });
      }

      const titles = list(targetTitles);
      if (titles.length > 0) {
        factsToInsert.push({
          org_id: orgId,
          career_profile_id: career.id,
          kind: 'preference',
          key: 'Target titles',
          value: titles.join(', '),
          evidence: 'Set during onboarding',
          verified: true,
          verified_by: user.id,
          verified_at: new Date().toISOString(),
          created_by: user.id,
        });
      }

      if (voiceBody.trim()) {
        factsToInsert.push({
          org_id: orgId,
          career_profile_id: career.id,
          kind: 'voice',
          key: voiceName.trim() || 'Voice sample',
          value: voiceBody.trim(),
          evidence: 'Provided during onboarding',
          verified: true,
          verified_by: user.id,
          verified_at: new Date().toISOString(),
          created_by: user.id,
        });
      }

      if (factsToInsert.length > 0) {
        const { error: factsError } = await supabase.schema('workos').from('context_facts').insert(factsToInsert as never);
        if (factsError) throw factsError;
      }

      const config = searchProfileTemplateConfig(searchProfileTemplateForTitles(titles));
      config.seniority.include = seniority as typeof config.seniority.include;
      config.locations.regions = (regions.length > 0 ? regions : ['worldwide']) as typeof config.locations.regions;
      config.filters.minSalary = salaryMin ? Number(salaryMin) : null;
      config.filters.currency = currency;

      const { error: searchError } = await supabase.schema('workos').from('search_profiles').insert({
        org_id: orgId as string,
        career_profile_id: career.id,
        name: 'Primary search',
        description: 'Starter search from onboarding. Tune it, then activate it in Search Studio.',
        config: config as unknown as NonNullable<Json>,
        active: false,
        created_by: user.id,
      });
      if (searchError) throw searchError;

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
      <div className="w-full max-w-2xl">
        <div className="mb-6 flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent text-sm font-bold text-[var(--accent-contrast)]">W</span>
          <span className="text-sm font-semibold">WorkOS</span>
          <Badge tone="info">setup</Badge>
        </div>

        <Card className="p-6">
          <div className="flex items-center gap-2 text-accent">
            {(() => {
              const Icon = STEPS[step]!.icon;
              return <Icon className="h-5 w-5" aria-hidden />;
            })()}
            <span className="text-xs font-semibold uppercase tracking-wider">Step {step + 1} of {STEPS.length}</span>
          </div>
          <h1 className="mt-3 text-2xl font-semibold tracking-tight">{STEPS[step]!.title}</h1>
          <div className="mt-3">
            <Progress value={(step / (STEPS.length - 1)) * 100} label="Onboarding progress" />
          </div>

          {error ? <InlineAlert tone="danger" title="Setup issue" className="mt-4">{error}</InlineAlert> : null}

          {step === 0 ? (
            <div className="mt-5 space-y-4">
              <p className="text-sm text-muted">Name the workspace. You will be the owner.</p>
              <FormField label="Workspace name" htmlFor="org-name" required>
                <Input id="org-name" value={workspaceName} onChange={(e) => setWorkspaceName(e.target.value)} placeholder="Acme Career Lab" />
              </FormField>
              <FormField label="Workspace URL" htmlFor="org-slug" required hint="Lowercase letters, numbers, and hyphens.">
                <Input
                  id="org-slug"
                  value={effectiveSlug}
                  onChange={(e) => {
                    setSlugTouched(true);
                    setSlug(slugify(e.target.value));
                  }}
                  placeholder="acme-career"
                />
              </FormField>
            </div>
          ) : null}

          {step === 1 ? (
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <FormField label="Career profile name" htmlFor="career-name" required className="sm:col-span-2">
                <Input id="career-name" value={identity.name} onChange={(e) => setIdentity({ ...identity, name: e.target.value })} />
              </FormField>
              <FormField label="Headline" htmlFor="career-headline" className="sm:col-span-2">
                <Input id="career-headline" value={identity.headline} onChange={(e) => setIdentity({ ...identity, headline: e.target.value })} placeholder="Technical operations and customer success" />
              </FormField>
              <FormField label="Email" htmlFor="career-email">
                <Input id="career-email" type="email" value={identity.email} onChange={(e) => setIdentity({ ...identity, email: e.target.value })} />
              </FormField>
              <FormField label="Phone" htmlFor="career-phone">
                <Input id="career-phone" value={identity.phone} onChange={(e) => setIdentity({ ...identity, phone: e.target.value })} />
              </FormField>
              <FormField label="Location" htmlFor="career-location">
                <Input id="career-location" value={identity.location} onChange={(e) => setIdentity({ ...identity, location: e.target.value })} placeholder="Remote — Nigeria" />
              </FormField>
              <FormField label="Timezone" htmlFor="career-timezone">
                <Input id="career-timezone" value={identity.timezone} onChange={(e) => setIdentity({ ...identity, timezone: e.target.value })} />
              </FormField>
              <FormField label="Work authorization" htmlFor="career-auth">
                <Input id="career-auth" value={identity.workAuthorization} onChange={(e) => setIdentity({ ...identity, workAuthorization: e.target.value })} />
              </FormField>
              <FormField label="Notice period" htmlFor="career-notice">
                <Input id="career-notice" value={identity.noticePeriod} onChange={(e) => setIdentity({ ...identity, noticePeriod: e.target.value })} placeholder="2 weeks" />
              </FormField>
              <FormField label="Salary floor" htmlFor="career-salary">
                <Input id="career-salary" type="number" min={0} value={identity.salaryMin} onChange={(e) => setIdentity({ ...identity, salaryMin: e.target.value })} />
              </FormField>
              <FormField label="Currency" htmlFor="career-currency">
                <Select id="career-currency" value={identity.salaryCurrency} onChange={(e) => setIdentity({ ...identity, salaryCurrency: e.target.value })}>
                  {['USD', 'EUR', 'GBP', 'NGN', 'CAD'].map((value) => <option key={value} value={value}>{value}</option>)}
                </Select>
              </FormField>
              <FormField label="Summary" htmlFor="career-summary" className="sm:col-span-2">
                <Textarea id="career-summary" value={identity.summary} onChange={(e) => setIdentity({ ...identity, summary: e.target.value })} rows={2} />
              </FormField>
            </div>
          ) : null}

          {step === 2 ? (
            <div className="mt-5 space-y-3">
              <p className="text-sm text-muted">Paste a resume, LinkedIn export, or bio. You will review before anything is saved.</p>
              <div className="flex gap-2">
                <Select value={proofSource} onChange={(e) => setProofSource(e.target.value)} className="w-40">
                  <option value="resume">Resume</option>
                  <option value="linkedin">LinkedIn</option>
                  <option value="bio">Bio</option>
                </Select>
                <Button type="button" variant="secondary" onClick={parseFacts} disabled={!proofText.trim()}>Preview facts</Button>
              </div>
              <FormField label="Paste text" htmlFor="proof-text">
                <Textarea id="proof-text" value={proofText} onChange={(e) => setProofText(e.target.value)} rows={7} placeholder={'Skills: Customer Success, Zendesk, SQL\n\nExperience\n- Recovered 61.4% of abandoned signups...'} />
              </FormField>
              {parsedFacts ? (
                <div className="max-h-64 space-y-1 overflow-y-auto pr-1">
                  {parsedFacts.map((fact, index) => (
                    <label key={`${fact.kind}-${index}`} className="flex items-start gap-2 rounded-card border border-border p-2 text-[11px]">
                      <input
                        type="checkbox"
                        className="mt-0.5 h-3.5 w-3.5"
                        checked={selectedFacts.has(index)}
                        onChange={(e) => {
                          const next = new Set(selectedFacts);
                          if (e.target.checked) next.add(index); else next.delete(index);
                          setSelectedFacts(next);
                        }}
                      />
                      <span className="min-w-0">
                        <span className="flex items-center gap-1.5"><Badge tone="neutral">{fact.kind}</Badge><span className="font-medium">{fact.key}</span></span>
                        <span className="mt-0.5 line-clamp-2 block text-muted">{fact.value}</span>
                      </span>
                    </label>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}

          {step === 3 ? (
            <div className="mt-5 space-y-4">
              <FormField label="Target titles" htmlFor="target-titles" hint="Comma-separated; used for fit scoring.">
                <Input id="target-titles" value={targetTitles} onChange={(e) => setTargetTitles(e.target.value)} />
              </FormField>
              <FormField label="Seniority">
                <ToggleChips options={SENIORITY} selected={seniority as typeof SENIORITY[number][]} onChange={(next) => setSeniority(next)} label="Seniority levels" />
              </FormField>
              <FormField label="Regions">
                <ToggleChips options={GEO_REGIONS} selected={regions as typeof GEO_REGIONS[number][]} onChange={(next) => setRegions(next)} label="Regions" />
              </FormField>
              <div className="grid gap-3 sm:grid-cols-2">
                <FormField label="Salary floor" htmlFor="search-salary">
                  <Input id="search-salary" type="number" value={salaryMin} onChange={(e) => setSalaryMin(e.target.value)} />
                </FormField>
                <FormField label="Currency" htmlFor="search-currency">
                  <Select id="search-currency" value={currency} onChange={(e) => setCurrency(e.target.value)}>
                    {['USD', 'EUR', 'GBP', 'NGN', 'CAD'].map((value) => <option key={value} value={value}>{value}</option>)}
                  </Select>
                </FormField>
              </div>
            </div>
          ) : null}

          {step === 4 ? (
            <div className="mt-5 space-y-4">
              <p className="text-sm text-muted">Optional, but this is what makes published content sound like you.</p>
              <FormField label="Audience" htmlFor="onboard-audience">
                <Textarea id="onboard-audience" value={audience} onChange={(e) => setAudience(e.target.value)} rows={2} placeholder="Who are you writing for?" />
              </FormField>
              <FormField label="Positioning / thesis" htmlFor="onboard-positioning">
                <Textarea id="onboard-positioning" value={positioning} onChange={(e) => setPositioning(e.target.value)} rows={2} />
              </FormField>
              <FormField label="Pillars" htmlFor="onboard-pillars" hint="Comma-separated">
                <Input id="onboard-pillars" value={pillars} onChange={(e) => setPillars(e.target.value)} placeholder="support ops, proof, AI QA" />
              </FormField>
              <FormField label="Voice sample name" htmlFor="onboard-voice-name">
                <Input id="onboard-voice-name" value={voiceName} onChange={(e) => setVoiceName(e.target.value)} />
              </FormField>
              <FormField label="Voice sample" htmlFor="onboard-voice">
                <Textarea id="onboard-voice" value={voiceBody} onChange={(e) => setVoiceBody(e.target.value)} rows={4} placeholder="Paste a post or paragraph that sounds like you." />
              </FormField>
            </div>
          ) : null}

          <div className="mt-6 flex items-center justify-between gap-2">
            <Button type="button" variant="ghost" onClick={() => setStep((value) => Math.max(0, value - 1))} disabled={step === 0 || busy}>
              <ArrowLeft className="h-4 w-4" aria-hidden />
              Back
            </Button>
            <div className="flex gap-2">
              {step < STEPS.length - 1 ? (
                <>
                  {step > 1 ? (
                    <Button type="button" variant="ghost" onClick={() => setStep((value) => value + 1)} disabled={busy}>
                      Skip
                    </Button>
                  ) : null}
                  <Button type="button" variant="primary" onClick={() => setStep((value) => value + 1)} disabled={!canContinue || busy}>
                    Continue
                    <ArrowRight className="h-4 w-4" aria-hidden />
                  </Button>
                </>
              ) : (
                <Button type="button" variant="primary" onClick={() => void finish()} loading={busy}>
                  <Check className="h-4 w-4" aria-hidden />
                  Finish setup
                </Button>
              )}
            </div>
          </div>
        </Card>

        <p className="mt-4 flex items-center justify-center gap-1.5 text-[11px] text-muted">
          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
          You can edit all of this later in Settings → Context.
        </p>
      </div>
    </div>
  );
}
