import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { BarChart3, RefreshCw } from 'lucide-react';
import { useCurrentOrg } from '@/app/use-current-org';
import { apiFetch } from '@/lib/api/client';
import { PageContainer } from '@/app/app-shell';
import { PageHeader } from '@/components/ui/page-header';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Stat } from '@/components/ui/stat';
import { Progress } from '@/components/ui/progress';
import { EmptyState } from '@/components/ui/empty-state';
import { InlineAlert } from '@/components/ui/inline-alert';
import { Skeleton } from '@/components/ui/skeleton';

interface Insights {
  generatedAt: string;
  runs: {
    total: number;
    completed: number;
    failed: number;
    successRate: number;
    byStatus: Record<string, number>;
    sources: Array<{ name: string; fetched: number; inserted: number; failed: number; succeeded: number }>;
  };
  opportunities: {
    total: number;
    byStatus: Record<string, number>;
    byDirection: Record<string, number>;
    averageFit: number;
    applied: number;
    appliedWithArtifact: number;
    artifactCoverage: number;
  };
  artifacts: {
    total: number;
    byStatus: Record<string, number>;
    grounding: { supported: number; weak: number; unsupported: number; total: number; passRate: number };
  };
  llm: {
    runs: number;
    tokens: number;
    costUsd: number;
    fallbacks: number;
    succeeded: number;
    fallbackRate: number;
    byProvider: Record<string, { runs: number; tokens: number; costUsd: number }>;
  };
  content: {
    total: number;
    byStatus: Record<string, number>;
    byPlatform: Record<string, number>;
    calibration: { measured: number; targetMet: number; metRate: number };
    engagement: Record<string, number>;
  };
}

function CountRow({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex items-center justify-between text-xs">
      <span className="capitalize text-muted">{label.replace(/_/g, ' ')}</span>
      <span className="font-medium tabular-nums">{value}</span>
    </div>
  );
}

export function InsightsPage() {
  const org = useCurrentOrg();
  const insightsQuery = useQuery({
    queryKey: ['insights', org.id],
    queryFn: () => apiFetch<Insights>(`/v1/orgs/${org.id}/insights`, {}, org.id),
  });

  const data = insightsQuery.data;
  const empty =
    data &&
    data.runs.total === 0 &&
    data.opportunities.total === 0 &&
    data.artifacts.total === 0 &&
    data.content.total === 0;

  return (
    <PageContainer>
      <PageHeader
        title="Insights"
        description="Only metrics that change a decision: source yield, grounding, artifact coverage, content calibration, and LLM cost."
        meta={data ? <Badge tone="neutral">{new Date(data.generatedAt).toLocaleString()}</Badge> : null}
        actions={
          <Button
            variant="ghost"
            size="sm"
            onClick={() => void insightsQuery.refetch()}
            loading={insightsQuery.isFetching}
          >
            <RefreshCw className="h-4 w-4" aria-hidden />
            Refresh
          </Button>
        }
      />

      {insightsQuery.isLoading ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <Skeleton className="h-40" />
          <Skeleton className="h-40" />
        </div>
      ) : insightsQuery.isError ? (
        <InlineAlert tone="danger" title="Could not load insights">
          {insightsQuery.error instanceof Error ? insightsQuery.error.message : 'Unknown error'}
        </InlineAlert>
      ) : empty ? (
        <EmptyState
          icon={BarChart3}
          title="No signal yet"
          description="Run a search, generate an artifact, or publish content. Insights appear once there is data."
          action={
            <Button asChild variant="primary">
              <Link to={`/${org.slug}/hunt`}>Open Hunt</Link>
            </Button>
          }
          secondary={
            <Button asChild variant="secondary">
              <Link to={`/${org.slug}/publish`}>Open Publish</Link>
            </Button>
          }
        />
      ) : data ? (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat
              label="Run success"
              value={`${data.runs.successRate}%`}
              hint={`${data.runs.completed} completed · ${data.runs.failed} failed`}
              tone={data.runs.successRate >= 80 ? 'success' : data.runs.failed > 0 ? 'warning' : 'default'}
            />
            <Stat
              label="Pipeline leads"
              value={data.opportunities.total}
              hint={`${data.opportunities.applied} applied · avg fit ${data.opportunities.averageFit}`}
            />
            <Stat
              label="Artifact grounding"
              value={`${data.artifacts.grounding.passRate}%`}
              hint={`${data.artifacts.grounding.unsupported} unsupported claims`}
              tone={data.artifacts.grounding.unsupported > 0 ? 'warning' : 'success'}
            />
            <Stat
              label="Content target met"
              value={`${data.content.calibration.metRate}%`}
              hint={`${data.content.calibration.targetMet}/${data.content.calibration.measured} measured`}
              tone={data.content.calibration.metRate >= 50 ? 'success' : 'default'}
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card className="p-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold">Source yield</h2>
                <Badge tone="neutral">{data.runs.total} runs</Badge>
              </div>
              {data.runs.sources.length === 0 ? (
                <p className="mt-3 text-xs text-muted">No source stats yet.</p>
              ) : (
                <div className="mt-3 space-y-3">
                  {data.runs.sources.map((source) => {
                    const yieldRate = source.fetched === 0 ? 0 : (source.inserted / source.fetched) * 100;
                    return (
                      <div key={source.name}>
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium">{source.name}</span>
                          <span className="text-muted">
                            {source.inserted} matched / {source.fetched} fetched
                          </span>
                        </div>
                        <Progress value={yieldRate} className="mt-1" label={`${source.name} yield`} />
                        <div className="mt-0.5 flex justify-between text-[10px] text-muted">
                          <span>{source.succeeded} ok · {source.failed} failed</span>
                          <span>{Math.round(yieldRate)}% yield</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>

            <Card className="p-5">
              <h2 className="text-sm font-semibold">Cross-loop coverage</h2>
              <p className="mt-1 text-xs text-muted">
                Applied opportunities that have at least one tailored artifact.
              </p>
              <div className="mt-3 flex items-end justify-between gap-3">
                <div>
                  <div className="text-3xl font-semibold tabular-nums">{data.opportunities.artifactCoverage}%</div>
                  <div className="text-[11px] text-muted">
                    {data.opportunities.appliedWithArtifact} of {data.opportunities.applied} applied jobs
                  </div>
                </div>
                <Badge tone={data.opportunities.artifactCoverage >= 50 ? 'success' : 'warning'}>
                  {data.opportunities.artifactCoverage >= 50 ? 'on track' : 'gap'}
                </Badge>
              </div>
              <Progress value={data.opportunities.artifactCoverage} className="mt-3" label="Artifact coverage" />
              <div className="mt-4 grid grid-cols-2 gap-2 text-[11px]">
                <div className="rounded-card border border-border p-2">
                  <div className="text-muted">Directions</div>
                  <div className="mt-1 space-y-0.5">
                    {Object.entries(data.opportunities.byDirection).slice(0, 4).map(([key, value]) => (
                      <CountRow key={key} label={key} value={value} />
                    ))}
                  </div>
                </div>
                <div className="rounded-card border border-border p-2">
                  <div className="text-muted">Status</div>
                  <div className="mt-1 space-y-0.5">
                    {Object.entries(data.opportunities.byStatus).slice(0, 4).map(([key, value]) => (
                      <CountRow key={key} label={key} value={value} />
                    ))}
                  </div>
                </div>
              </div>
            </Card>

            <Card className="p-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold">Artifacts and grounding</h2>
                <Badge tone={data.artifacts.grounding.unsupported > 0 ? 'warning' : 'success'}>
                  {data.artifacts.total} total
                </Badge>
              </div>
              <div className="mt-3 space-y-1.5">
                {Object.entries(data.artifacts.byStatus).map(([key, value]) => (
                  <CountRow key={key} label={key} value={value} />
                ))}
              </div>
              <div className="mt-3 border-t border-border pt-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted">Claim support</span>
                  <span>{data.artifacts.grounding.passRate}%</span>
                </div>
                <Progress value={data.artifacts.grounding.passRate} className="mt-1" label="Grounding pass rate" />
                <div className="mt-1 flex justify-between text-[10px] text-muted">
                  <span>{data.artifacts.grounding.supported} supported</span>
                  <span>{data.artifacts.grounding.weak} weak</span>
                  <span>{data.artifacts.grounding.unsupported} unsupported</span>
                </div>
              </div>
            </Card>

            <Card className="p-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold">Content and calibration</h2>
                <Badge tone="neutral">{data.content.total} pieces</Badge>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2 text-[11px]">
                <div className="rounded-card border border-border p-2">
                  <div className="text-muted">Status</div>
                  <div className="mt-1 space-y-0.5">
                    {Object.entries(data.content.byStatus).map(([key, value]) => (
                      <CountRow key={key} label={key} value={value} />
                    ))}
                  </div>
                </div>
                <div className="rounded-card border border-border p-2">
                  <div className="text-muted">Platform</div>
                  <div className="mt-1 space-y-0.5">
                    {Object.entries(data.content.byPlatform).map(([key, value]) => (
                      <CountRow key={key} label={key} value={value} />
                    ))}
                  </div>
                </div>
              </div>
              <div className="mt-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted">Expectation hit rate</span>
                  <span>{data.content.calibration.metRate}%</span>
                </div>
                <Progress value={data.content.calibration.metRate} className="mt-1" label="Content target hit rate" />
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2 text-[10px] text-muted">
                {Object.entries(data.content.engagement).slice(0, 6).map(([key, value]) => (
                  <div key={key} className="rounded-card border border-border p-2">
                    <div className="capitalize">{key}</div>
                    <div className="text-sm font-medium text-fg">{value.toLocaleString()}</div>
                  </div>
                ))}
              </div>
            </Card>

            <Card className="p-5 lg:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold">LLM cost and reliability</h2>
                <Badge tone={data.llm.fallbackRate > 30 ? 'warning' : 'success'}>
                  {data.llm.fallbackRate}% fallback
                </Badge>
              </div>
              <div className="mt-3 grid gap-2 sm:grid-cols-4">
                <Stat label="LLM runs" value={data.llm.runs} />
                <Stat label="Tokens" value={data.llm.tokens.toLocaleString()} />
                <Stat label="Cost" value={`$${data.llm.costUsd.toFixed(4)}`} />
                <Stat label="Succeeded" value={data.llm.succeeded} tone="success" />
              </div>
              <div className="mt-3 grid gap-2 sm:grid-cols-3">
                {Object.entries(data.llm.byProvider).map(([provider, value]) => (
                  <div key={provider} className="rounded-card border border-border p-2 text-[11px]">
                    <div className="font-medium capitalize">{provider}</div>
                    <div className="text-muted">
                      {value.runs} runs · {value.tokens.toLocaleString()} tokens · ${value.costUsd.toFixed(4)}
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        </>
      ) : null}
    </PageContainer>
  );
}
