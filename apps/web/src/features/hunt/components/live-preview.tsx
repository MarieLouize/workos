import { useMemo, useState } from 'react';
import { CheckCircle2, FlaskConical, XCircle } from 'lucide-react';
import { dryRunPreview, type DryRunRow, type SearchProfileConfig } from '@workos/core';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Stat } from '@/components/ui/stat';
import { InlineAlert } from '@/components/ui/inline-alert';

function RowDetails({ row }: { row: DryRunRow }) {
  return (
    <div className="mt-2 space-y-2 border-t border-border pt-2 text-xs">
      <div className="flex flex-wrap gap-1.5">
        {row.evidence.length > 0 ? (
          row.evidence.map((evidence) => (
            <span
              key={`${evidence.field}-${evidence.term}-${evidence.direction}`}
              className="rounded-full border border-accent/30 bg-accent/10 px-2 py-0.5 text-[10px]"
            >
              {evidence.term} ({evidence.field} +{evidence.weight})
            </span>
          ))
        ) : (
          <span className="text-muted">No positive keyword evidence.</span>
        )}
      </div>
      <div className="grid gap-1 text-[11px] text-muted sm:grid-cols-2">
        <span>Seniority: <span className="text-fg">{row.seniority}</span></span>
        <span>Regions: <span className="text-fg">{row.regions.join(', ')}</span></span>
        <span>Salary: <span className="text-fg">{row.salaryMin ? `$${row.salaryMin.toLocaleString()}+` : 'unlisted'}</span></span>
        <span>Age: <span className="text-fg">{row.daysAgo}d</span></span>
      </div>
      {row.exclusionReasons.length > 0 ? (
        <ul className="list-disc pl-4 text-[11px] text-danger">
          {row.exclusionReasons.map((reason) => (
            <li key={reason}>{reason}</li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function PreviewRow({ row }: { row: DryRunRow }) {
  return (
    <details className="rounded-card border border-border p-3">
      <summary className="cursor-pointer list-none">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="truncate text-sm font-medium">{row.title}</div>
            <div className="truncate text-[11px] text-muted">
              {row.company} · {row.location}
            </div>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-1">
            <Badge tone={row.hardExcluded ? 'danger' : row.direction ? 'success' : 'warning'}>
              {row.hardExcluded ? 'excluded' : (row.directionLabel ?? 'unclassified')}
            </Badge>
            <span className="text-[11px] tabular-nums text-muted">fit {row.score}</span>
          </div>
        </div>
      </summary>
      <RowDetails row={row} />
    </details>
  );
}

export function LivePreview({
  config,
  onVerify,
  verifying,
  verification,
}: {
  config: SearchProfileConfig;
  onVerify?: () => void;
  verifying?: boolean;
  verification?: {
    total: number;
    matched: number;
    localTotal?: number;
    localMatched?: number;
    source: string;
    error?: string;
  } | null;
}) {
  const [now] = useState(() => new Date());
  const summary = useMemo(() => dryRunPreview({ config, now, limit: 6 }), [config, now]);

  return (
    <div className="space-y-3">
      <Card className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FlaskConical className="h-4 w-4 text-accent" aria-hidden />
            <h2 className="text-sm font-semibold">Live preview</h2>
            <Badge tone="info">fixtures</Badge>
          </div>
          {onVerify ? (
            <Button type="button" variant="secondary" size="sm" onClick={onVerify} loading={verifying}>
              Verify on server
            </Button>
          ) : null}
        </div>
        <p className="mt-1 text-xs text-muted">
          {summary.total} labeled sample listings. Updates as you edit; no scrape is run.
        </p>

        {verification ? (
          <InlineAlert
            tone={
              verification.error
                ? 'danger'
                : verification.matched === verification.localMatched &&
                    verification.total === verification.localTotal
                  ? 'success'
                  : 'warning'
            }
            title={
              verification.error
                ? 'Server dry run failed'
                : verification.matched === verification.localMatched &&
                    verification.total === verification.localTotal
                  ? 'Server dry run matches local'
                  : 'Server and local previews differ'
            }
            className="mt-3"
          >
            {verification.error
              ? verification.error
              : `${verification.source} config · server ${verification.matched}/${verification.total}, local ${verification.localMatched}/${verification.localTotal}.`}
          </InlineAlert>
        ) : null}

        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Stat label="Matched" value={summary.matched} tone="success" />
          <Stat label="Excluded" value={summary.excluded} tone="danger" />
          <Stat label="Unclassified" value={summary.unclassified} tone="warning" />
          <Stat label="Avg fit" value={summary.averageScore} />
        </div>

        <div className="mt-4">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted">By direction</h3>
          {summary.byDirection.length === 0 ? (
            <p className="mt-1 text-xs text-muted">No directional matches yet. Add title or body keywords.</p>
          ) : (
            <div className="mt-2 space-y-2">
              {summary.byDirection.map((direction) => (
                <div key={direction.key}>
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="truncate">{direction.label}</span>
                    <span className="text-muted">{direction.count} · avg {direction.averageScore}</span>
                  </div>
                  <Progress
                    value={(direction.count / Math.max(1, summary.matched)) * 100}
                    className="mt-1"
                    label={`${direction.label} share of matches`}
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      </Card>

      <Card className="p-4">
        <h3 className="text-sm font-semibold">Top matches</h3>
        <p className="text-xs text-muted">Expand a row to see the evidence and filter reasons.</p>
        <div className="mt-3 space-y-2">
          {summary.samples.length === 0 ? (
            <p className="text-xs text-muted">No matches. Try lowering min scores or adding keywords.</p>
          ) : (
            summary.samples.map((row) => <PreviewRow key={row.id} row={row} />)
          )}
        </div>
      </Card>

      {summary.excludedSamples.length > 0 ? (
        <Card className="p-4">
          <div className="flex items-center gap-2">
            <XCircle className="h-4 w-4 text-danger" aria-hidden />
            <h3 className="text-sm font-semibold">Excluded examples</h3>
          </div>
          <p className="text-xs text-muted">These show why hard filters exist — and whether they are too broad.</p>
          <div className="mt-3 space-y-2">
            {summary.excludedSamples.map((row) => (
              <PreviewRow key={row.id} row={row} />
            ))}
          </div>
        </Card>
      ) : null}

      {summary.unclassifiedSamples.length > 0 ? (
        <Card className="p-4">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-warning" aria-hidden />
            <h3 className="text-sm font-semibold">Unclassified examples</h3>
          </div>
          <p className="text-xs text-muted">
            No direction passed its min score. The app never guesses a direction.
          </p>
          <div className="mt-3 space-y-2">
            {summary.unclassifiedSamples.map((row) => (
              <PreviewRow key={row.id} row={row} />
            ))}
          </div>
        </Card>
      ) : null}
    </div>
  );
}
