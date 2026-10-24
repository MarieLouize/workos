import { PREVIEW_JOBS, type PreviewJob } from './fixtures/preview-jobs.js';
import { scoreJob, type ScoreResult } from './scoring.js';
import type { SearchProfileConfig } from './search-profile.js';

export interface DryRunEvidence {
  field: string;
  term: string;
  weight: number;
  direction: string;
}

export interface DryRunRow {
  id: string;
  title: string;
  company: string;
  location: string;
  source: string;
  salaryMin: number | null;
  daysAgo: number;
  direction: string | null;
  directionLabel: string | null;
  confidence: number;
  score: number;
  hardExcluded: boolean;
  exclusionReasons: string[];
  seniority: string;
  regions: string[];
  evidence: DryRunEvidence[];
}

export interface DirectionBreakdown {
  key: string;
  label: string;
  count: number;
  averageScore: number;
}

export interface DryRunSummary {
  total: number;
  matched: number;
  excluded: number;
  unclassified: number;
  averageScore: number;
  byDirection: DirectionBreakdown[];
  samples: DryRunRow[];
  excludedSamples: DryRunRow[];
  unclassifiedSamples: DryRunRow[];
}

export interface DryRunInput {
  config: SearchProfileConfig;
  jobs?: PreviewJob[];
  profile?: {
    skills?: string[];
    targetTitles?: string[];
  };
  now?: Date;
  limit?: number;
}

function toRow(job: PreviewJob, result: ScoreResult): DryRunRow {
  const evidence = result.classification.scores
    .filter((entry) => entry.evidence.length > 0)
    .flatMap((entry) =>
      entry.evidence.map((item) => ({
        field: item.field,
        term: item.term,
        weight: item.weight,
        direction: entry.label,
      })),
    )
    .slice(0, 8);

  return {
    id: job.id,
    title: job.title,
    company: job.company,
    location: job.location,
    source: job.source,
    salaryMin: job.salaryMin,
    daysAgo: job.daysAgo,
    direction: result.classification.direction,
    directionLabel: result.classification.label,
    confidence: result.classification.confidence,
    score: result.score,
    hardExcluded: result.hardExcluded,
    exclusionReasons: result.exclusionReasons,
    seniority: result.classification.seniority.level,
    regions: result.classification.geo.regions,
    evidence,
  };
}

/**
 * Deterministic preview against bundled fixtures. No network, no writes, and
 * the same core as the worker. Used by the live preview and the dry-run API.
 */
export function dryRunPreview(input: DryRunInput): DryRunSummary {
  const { config, jobs = PREVIEW_JOBS, profile = {}, now = new Date(), limit = 8 } = input;

  const rows: DryRunRow[] = jobs.map((job) => {
    const result = scoreJob({
      config,
      profile,
      now,
      job: {
        title: job.title,
        body: job.body,
        location: job.location,
        salaryMin: job.salaryMin,
        datePosted: new Date(now.getTime() - job.daysAgo * 86_400_000),
        tags: job.tags,
      },
    });
    return toRow(job, result);
  });

  const matched = rows.filter((row) => !row.hardExcluded && row.direction !== null);
  const excluded = rows.filter((row) => row.hardExcluded);
  const unclassified = rows.filter((row) => !row.hardExcluded && row.direction === null);

  const byDirectionMap = new Map<string, { label: string; total: number; count: number }>();
  for (const row of matched) {
    if (!row.direction) continue;
    const current = byDirectionMap.get(row.direction) ?? {
      label: row.directionLabel ?? row.direction,
      total: 0,
      count: 0,
    };
    current.total += row.score;
    current.count += 1;
    byDirectionMap.set(row.direction, current);
  }

  const byDirection = [...byDirectionMap.entries()]
    .map(([key, value]) => ({
      key,
      label: value.label,
      count: value.count,
      averageScore: Math.round(value.total / value.count),
    }))
    .sort((a, b) => b.count - a.count);

  const byScore = (a: DryRunRow, b: DryRunRow) => b.score - a.score;

  return {
    total: rows.length,
    matched: matched.length,
    excluded: excluded.length,
    unclassified: unclassified.length,
    averageScore:
      matched.length > 0
        ? Math.round(matched.reduce((total, row) => total + row.score, 0) / matched.length)
        : 0,
    byDirection,
    samples: [...matched].sort(byScore).slice(0, limit),
    excludedSamples: [...excluded].sort(byScore).slice(0, limit),
    unclassifiedSamples: [...unclassified].sort(byScore).slice(0, limit),
  };
}
