import { ShieldCheck } from 'lucide-react';
import type { ClassificationResult, ScoreResult } from '@workos/core';
import { Badge } from '@/components/ui/badge';
import { InlineAlert } from '@/components/ui/inline-alert';
import { Progress } from '@/components/ui/progress';

export function ClassificationResultView({
  classification,
  score,
}: {
  classification: ClassificationResult;
  score: ScoreResult;
}) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={classification.direction ? 'success' : 'warning'}>
          {classification.label ?? 'Unclassified'}
        </Badge>
        <Badge tone="info">confidence {(classification.confidence * 100).toFixed(0)}%</Badge>
        <Badge tone={classification.seniority.included === false ? 'danger' : 'neutral'}>
          {classification.seniority.level}
        </Badge>
        <Badge tone="neutral">{classification.geo.regions.join(', ')}</Badge>
        <Badge tone={score.hardExcluded ? 'danger' : 'success'}>fit {score.score}</Badge>
      </div>

      {score.hardExcluded ? (
        <InlineAlert tone="danger" title="Hard exclusions">
          <ul className="list-disc pl-4">
            {score.exclusionReasons.map((reason) => (
              <li key={reason}>{reason}</li>
            ))}
          </ul>
        </InlineAlert>
      ) : null}

      <div>
        <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">Why</h3>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {classification.scores
            .filter((entry) => entry.evidence.length > 0)
            .flatMap((entry) =>
              entry.evidence.map((evidence) => (
                <span
                  key={`${entry.key}-${evidence.field}-${evidence.term}`}
                  className="rounded-full border border-accent/30 bg-accent/10 px-2 py-0.5 text-[10px] text-fg"
                >
                  {entry.label}: “{evidence.term}” ({evidence.field} +{evidence.weight})
                </span>
              )),
            )}
          {classification.scores.every((entry) => entry.evidence.length === 0) ? (
            <span className="text-xs text-muted">No positive keyword evidence.</span>
          ) : null}
        </div>
      </div>

      <div>
        <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">Score breakdown</h3>
        <div className="mt-2 space-y-2">
          {Object.entries(score.breakdown).map(([component, item]) => (
            <div key={component}>
              <div className="flex items-center justify-between text-xs">
                <span className="capitalize">{component}</span>
                <span className="tabular-nums text-muted">
                  {item.points.toFixed(1)} / {item.weight}
                </span>
              </div>
              <Progress value={item.raw * 100} className="mt-1" label={`${component} score`} />
              <p className="mt-0.5 text-[10px] text-muted">{item.reason}</p>
            </div>
          ))}
        </div>
      </div>

      <details className="rounded-card border border-border p-3 text-xs">
        <summary className="cursor-pointer font-medium">All direction scores</summary>
        <ul className="mt-2 space-y-1.5">
          {classification.scores.map((entry) => (
            <li key={entry.key} className="flex items-center justify-between gap-2">
              <span>{entry.label}</span>
              <span className="text-muted">
                {entry.score} · {(entry.confidence * 100).toFixed(0)}%
                {entry.rejectedBy.length > 0 ? ' · rejected' : ''}
              </span>
            </li>
          ))}
        </ul>
      </details>

      <p className="flex items-center gap-1.5 text-[11px] text-muted">
        <ShieldCheck className="h-3.5 w-3.5" aria-hidden />
        Deterministic and reproducible. LLM assistance is optional and advisory only.
      </p>
    </div>
  );
}
