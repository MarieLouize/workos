import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Building2,
  Database,
  Gauge,
  ShieldCheck,
  Users,
  UsersRound,
} from 'lucide-react';
import { planLimits } from '@workos/core';
import { useCurrentOrg } from '@/app/use-current-org';
import { useAuth } from '@/app/auth';
import { useActiveCareerProfile } from '@/app/career-profile';
import { PageContainer } from '@/app/app-shell';
import { PageHeader } from '@/components/ui/page-header';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { InlineAlert } from '@/components/ui/inline-alert';
import { cn } from '@/lib/cn';
import { MembersTab } from './members-tab';
import { TeamsTab } from './teams-tab';
import { UsageTab } from './usage-tab';
import { AuditTab } from './audit-tab';
import { DataTab } from './data-tab';

const TABS = [
  { key: 'organization', label: 'Organization', icon: Building2 },
  { key: 'members', label: 'Members', icon: Users },
  { key: 'teams', label: 'Teams', icon: UsersRound },
  { key: 'usage', label: 'Usage', icon: Gauge },
  { key: 'audit', label: 'Audit', icon: ShieldCheck },
  { key: 'data', label: 'Data', icon: Database },
] as const;

type TabKey = (typeof TABS)[number]['key'];

function OrganizationTab({ org }: { org: ReturnType<typeof useCurrentOrg> }) {
  const { refreshOrgs, user } = useAuth();
  const { profiles, profile, setActive, refetch } = useActiveCareerProfile(org.id);
  const [newName, setNewName] = useState('');
  const [newKind, setNewKind] = useState<'personal' | 'brand' | 'client'>('personal');
  const [creating, setCreating] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const limits = planLimits(org.plan);

  const createProfile = async () => {
    if (!newName.trim() || !user) return;
    setCreating(true);
    setProfileError(null);
    try {
      const { getSupabase } = await import('@/lib/supabase/client');
      const { data, error } = await getSupabase()
        .schema('workos').from('career_profiles')
        .insert({ org_id: org.id, name: newName.trim(), kind: newKind, owner_user_id: user.id })
        .select('*')
        .single();
      if (error) throw error;
      setNewName('');
      setActive(data);
      await refetch();
    } catch (createError) {
      setProfileError(createError instanceof Error ? createError.message : 'Could not create profile');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
      <Card className="p-5">
        <h2 className="text-sm font-semibold">Organization</h2>
        <dl className="mt-3 space-y-2 text-sm">
          <div className="flex justify-between gap-3">
            <dt className="text-muted">Name</dt>
            <dd className="font-medium">{org.name}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-muted">Slug</dt>
            <dd className="font-mono text-xs">{org.slug}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-muted">Your role</dt>
            <dd className="capitalize">{org.role}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-muted">Plan</dt>
            <dd className="capitalize">{org.plan}</dd>
          </div>
        </dl>
        <Button
          variant="ghost"
          size="sm"
          className="mt-3"
          onClick={() => void refreshOrgs()}
        >
          Refresh workspace
        </Button>
      </Card>

      <div className="space-y-4">
        <Card className="p-5">
          <h2 className="text-sm font-semibold">Career profiles</h2>
          <p className="mt-1 text-xs text-muted">
            Each profile has its own evidence, search profiles, artifacts, and publishing context.
          </p>
          {profileError ? <InlineAlert tone="danger" title="Could not create profile" className="mt-3">{profileError}</InlineAlert> : null}
          <div className="mt-3 space-y-1.5">
            {profiles.map((candidate) => (
              <div key={candidate.id} className="flex items-center justify-between gap-2 rounded-card border border-border p-2.5">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-sm font-medium">{candidate.name}</span>
                    {candidate.id === profile?.id ? <Badge tone="success">active</Badge> : null}
                  </div>
                  <div className="text-[11px] capitalize text-muted">{candidate.kind}</div>
                </div>
                {candidate.id !== profile?.id ? (
                  <Button variant="ghost" size="sm" onClick={() => setActive(candidate)}>Use</Button>
                ) : (
                  <Button asChild variant="ghost" size="sm">
                    <Link to={`/${org.slug}/context`}>Edit</Link>
                  </Button>
                )}
              </div>
            ))}
          </div>
          <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_120px_auto]">
            <Input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="New profile name" aria-label="New profile name" />
            <Select value={newKind} onChange={(e) => setNewKind(e.target.value as typeof newKind)} aria-label="New profile type">
              <option value="personal">Personal</option>
              <option value="brand">Brand</option>
              <option value="client">Client</option>
            </Select>
            <Button variant="secondary" onClick={() => void createProfile()} loading={creating} disabled={!newName.trim()}>
              Add profile
            </Button>
          </div>
        </Card>

        <Card className="p-5">
          <div className="flex items-center gap-2">
            <Database className="h-4 w-4 text-accent" aria-hidden />
            <h2 className="text-sm font-semibold">Context</h2>
          </div>
          <p className="mt-1 text-xs text-muted">
            Skills, constraints, metrics, and voice samples used to ground artifacts.
          </p>
          <Button asChild variant="secondary" size="sm" className="mt-3">
            <Link to={`/${org.slug}/context`}>Manage context facts</Link>
          </Button>
        </Card>

        <Card className="p-5">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-accent" aria-hidden />
            <h2 className="text-sm font-semibold">Isolation and limits</h2>
          </div>
          <p className="mt-1 text-xs text-muted">
            Every tenant table has <code>org_id</code> and RLS. The API verifies membership on every
            privileged request; service-role keys never reach the browser.
          </p>
          <div className="mt-3 flex flex-wrap gap-2 text-[11px]">
            <Badge tone="neutral">{limits.members} seats</Badge>
            <Badge tone="neutral">{limits.runsPerMonth} runs/mo</Badge>
            <Badge tone="neutral">{limits.generationsPerMonth} generations/mo</Badge>
          </div>
        </Card>
      </div>
    </div>
  );
}

export function SettingsPage() {
  const org = useCurrentOrg();
  const [tab, setTab] = useState<TabKey>('organization');

  return (
    <PageContainer>
      <PageHeader
        title="Settings"
        description="People, teams, usage, audit history, and the data that grounds generated work."
        meta={<Badge tone="info">{org.role}</Badge>}
      />

      <div className="flex flex-wrap gap-1 rounded-input border border-border bg-surface-2 p-1">
        {TABS.map((item) => {
          const Icon = item.icon;
          const active = tab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              aria-pressed={active}
              className={cn(
                'flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors',
                active ? 'bg-surface text-fg' : 'text-muted hover:text-fg',
              )}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden />
              {item.label}
            </button>
          );
        })}
      </div>

      {tab === 'organization' ? <OrganizationTab org={org} /> : null}
      {tab === 'members' ? <MembersTab org={org} /> : null}
      {tab === 'teams' ? <TeamsTab org={org} /> : null}
      {tab === 'usage' ? <UsageTab org={org} /> : null}
      {tab === 'audit' ? <AuditTab org={org} /> : null}
      {tab === 'data' ? <DataTab org={org} /> : null}
    </PageContainer>
  );
}
