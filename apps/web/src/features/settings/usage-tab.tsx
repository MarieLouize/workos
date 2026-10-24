import { useQuery } from '@tanstack/react-query';
import { Gauge, RotateCcw } from 'lucide-react';
import type { OrgSummary } from '@/app/auth';
import { apiFetch } from '@/lib/api/client';
import { planLimits } from '@workos/core';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { InlineAlert } from '@/components/ui/inline-alert';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';

interface UsageResponse {
  plan: string;
  limits: {
    members: number;
    activeProfiles: number;
    runsPerMonth: number;
    generationsPerMonth: number;
    tokensPerMonth: number;
  };
  usage: {
    periodStart: string;
    scrapes: number;
    generations: number;
    tokens: number;
    storageBytes: number;
  };
  seats: { used: number; limit: number };
  profiles: { used: number; limit: number };
  remaining: { runs: number; generations: number; tokens: number };
}

function Meter({
  label,
  used,
  limit,
  hint,
  format,
}: {
  label: string;
  used: number;
  limit: number;
  hint?: string;
  format?: (value: number) => string;
}) {
  const pct = limit === 0 ? 0 : Math.min(100, (used / limit) * 100);
  const fmt = format ?? ((value: number) => value.toLocaleString());
  return (
    <div>
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium">{label}</span>
        <span className="text-muted">
          {fmt(used)} / {fmt(limit)}
        </span>
      </div>
      <Progress value={pct} className="mt-1.5" label={`${label} usage`} />
      {hint ? <p className="mt-1 text-[10px] text-muted">{hint}</p> : null}
    </div>
  );
}

export function UsageTab({ org }: { org: OrgSummary }) {
  const usageQuery = useQuery({
    queryKey: ['usage', org.id],
    queryFn: () => apiFetch<UsageResponse>(`/v1/orgs/${org.id}/usage`, {}, org.id),
  });

  const data = usageQuery.data;
  const fallbackLimits = planLimits(org.plan);

  return (
    <div className="space-y-4">
      <Card className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Gauge className="h-4 w-4 text-accent" aria-hidden />
            <h2 className="text-sm font-semibold">Plan and usage</h2>
          </div>
          <Badge tone="info">{data?.plan ?? org.plan}</Badge>
        </div>

        {usageQuery.isLoading ? (
          <div className="mt-4 space-y-3">
            <Skeleton className="h-12" />
            <Skeleton className="h-12" />
          </div>
        ) : usageQuery.isError ? (
          <InlineAlert tone="danger" title="Could not load usage" className="mt-3">
            {usageQuery.error instanceof Error ? usageQuery.error.message : 'Unknown error'}
          </InlineAlert>
        ) : data ? (
          <div className="mt-4 space-y-4">
            <div className="flex items-center justify-between rounded-card border border-border bg-surface-2/40 p-3 text-xs">
              <span className="text-muted">Billing period</span>
              <span className="font-medium">{data.usage.periodStart} → next month</span>
            </div>

            <Meter
              label="Seats"
              used={data.seats.used}
              limit={data.seats.limit}
              hint="Active members plus pending invitations."
            />
            <Meter
              label="Active search profiles"
              used={data.profiles.used}
              limit={data.profiles.limit}
              hint="Paused profiles do not count."
            />
            <Meter
              label="Scrape runs this month"
              used={data.usage.scrapes}
              limit={data.limits.runsPerMonth}
              hint={`${data.remaining.runs} remaining`}
            />
            <Meter
              label="Artifact generations this month"
              used={data.usage.generations}
              limit={data.limits.generationsPerMonth}
              hint={`${data.remaining.generations} remaining`}
            />
            <Meter
              label="LLM tokens this month"
              used={data.usage.tokens}
              limit={data.limits.tokensPerMonth}
              hint={`${data.remaining.tokens.toLocaleString()} remaining`}
            />
            <Meter
              label="Storage"
              used={data.usage.storageBytes}
              limit={100 * 1024 * 1024}
              format={(value) => `${(value / 1024 / 1024).toFixed(1)} MB`}
              hint="Soft display target for exported PDFs and documents."
            />
          </div>
        ) : null}
      </Card>

      <Card className="p-5">
        <h3 className="text-sm font-semibold">Plan limits</h3>
        <div className="mt-2 grid grid-cols-2 gap-2 text-xs text-muted sm:grid-cols-3">
          <div>Members: <span className="text-fg">{data?.limits.members ?? fallbackLimits.members}</span></div>
          <div>Active profiles: <span className="text-fg">{data?.limits.activeProfiles ?? fallbackLimits.activeProfiles}</span></div>
          <div>Runs/mo: <span className="text-fg">{data?.limits.runsPerMonth ?? fallbackLimits.runsPerMonth}</span></div>
          <div>Generations/mo: <span className="text-fg">{data?.limits.generationsPerMonth ?? fallbackLimits.generationsPerMonth}</span></div>
          <div>Tokens/mo: <span className="text-fg">{(data?.limits.tokensPerMonth ?? fallbackLimits.tokensPerMonth).toLocaleString()}</span></div>
        </div>
        <p className="mt-3 flex items-center gap-1.5 text-[11px] text-muted">
          <RotateCcw className="h-3.5 w-3.5" aria-hidden />
          Limits reset on the first day of each UTC month. Billing checkout is not wired yet; plan changes
          are operator-managed.
        </p>
      </Card>
    </div>
  );
}
