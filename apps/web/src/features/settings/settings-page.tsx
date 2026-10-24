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
import { PageContainer } from '@/app/app-shell';
import { PageHeader } from '@/components/ui/page-header';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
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
  const { refreshOrgs } = useAuth();
  const limits = planLimits(org.plan);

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
          <div className="flex items-center gap-2">
            <Database className="h-4 w-4 text-accent" aria-hidden />
            <h2 className="text-sm font-semibold">Context</h2>
          </div>
          <p className="mt-1 text-xs text-muted">
            Skills, constraints, metrics, and voice samples used to ground artifacts.
          </p>
          <Button asChild variant="secondary" size="sm" className="mt-3">
            <Link to={`/${org.slug}/settings/context`}>Manage context facts</Link>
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
