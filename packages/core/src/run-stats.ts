export type SourceRunStatus = 'succeeded' | 'failed' | 'skipped';

export interface SourceRunStats {
  status: SourceRunStatus;
  fetched: number;
  inserted: number;
  updated: number;
  skipped: number;
  durationMs: number;
  error?: string;
}

export interface RunStats {
  fetched: number;
  normalized: number;
  inserted: number;
  updated: number;
  skipped: number;
  byDirection: Record<string, number>;
  sources: Record<string, SourceRunStats>;
}

export function emptyRunStats(): RunStats {
  return {
    fetched: 0,
    normalized: 0,
    inserted: 0,
    updated: 0,
    skipped: 0,
    byDirection: {},
    sources: {},
  };
}

export interface RunDiffItem {
  opportunityId: string;
  title: string;
  company: string;
  score: number | null;
  direction: string | null;
  previousScore?: number | null;
  previousDirection?: string | null;
}

export interface RunDiff {
  hasPrevious: boolean;
  previousRunId: string | null;
  added: RunDiffItem[];
  removed: RunDiffItem[];
  changed: RunDiffItem[];
  unchanged: number;
  addedCount: number;
  removedCount: number;
  changedCount: number;
}
