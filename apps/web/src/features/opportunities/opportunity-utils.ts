import type { OpportunityRow } from '@workos/db';

export const COLUMNS: Array<{
  key: OpportunityRow['status'];
  label: string;
  tone: 'info' | 'success' | 'warning' | 'danger' | 'neutral';
}> = [
  { key: 'new', label: 'New', tone: 'info' },
  { key: 'shortlisted', label: 'Shortlisted', tone: 'success' },
  { key: 'applied', label: 'Applied', tone: 'warning' },
  { key: 'rejected', label: 'Rejected', tone: 'danger' },
  { key: 'archived', label: 'Archived', tone: 'neutral' },
];

export interface EvidenceChip {
  directionLabel?: string;
  field?: string;
  term?: string;
  weight?: number;
}

export interface BreakdownRow {
  points?: number;
  weight?: number;
  reason?: string;
}

export function explanationOf(row: OpportunityRow): {
  evidence: EvidenceChip[];
  breakdown: Record<string, BreakdownRow>;
  exclusionReasons: string[];
} {
  const raw = row.explanation;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { evidence: [], breakdown: {}, exclusionReasons: [] };
  }
  const record = raw as Record<string, unknown>;
  const evidence = Array.isArray(record.evidence) ? (record.evidence as EvidenceChip[]) : [];
  const breakdown =
    record.scoreBreakdown && typeof record.scoreBreakdown === 'object'
      ? (record.scoreBreakdown as Record<string, BreakdownRow>)
      : {};
  const exclusionReasons = Array.isArray(record.exclusionReasons)
    ? (record.exclusionReasons as string[])
    : [];
  return { evidence, breakdown, exclusionReasons };
}

export function scoreTone(score: number | null): 'success' | 'info' | 'neutral' {
  if (score === null) return 'neutral';
  if (score >= 75) return 'success';
  if (score >= 50) return 'info';
  return 'neutral';
}

export function salary(row: OpportunityRow): string | null {
  if (!row.salary_min && !row.salary_max) return null;
  const currency = row.currency ?? 'USD';
  const format = (value: number) => value.toLocaleString();
  if (row.salary_min && row.salary_max && row.salary_min !== row.salary_max) {
    return `${currency} ${format(row.salary_min)}–${format(row.salary_max)}`;
  }
  return `${currency} ${format(row.salary_min ?? row.salary_max ?? 0)}+`;
}

export function ageDays(row: OpportunityRow): number {
  const date = new Date(row.date_posted ?? row.discovered_at);
  return Math.max(0, Math.round((Date.now() - date.getTime()) / 86_400_000));
}
