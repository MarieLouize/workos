import type { ScoringWeights, SearchProfileConfig, SourceConfig } from '@workos/core';

export function keyFromLabel(label: string, existing: string[]): string {
  const base =
    label
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 40) || 'direction';

  let candidate = base;
  let counter = 2;
  while (existing.includes(candidate)) {
    candidate = `${base}_${counter}`;
    counter += 1;
  }
  return candidate;
}

export function normalizeWeights(weights: ScoringWeights): ScoringWeights {
  const keys = Object.keys(weights) as (keyof ScoringWeights)[];
  const total = keys.reduce((sum, key) => sum + weights[key], 0);

  if (total === 0) {
    const even = Math.floor(100 / keys.length);
    const result = { ...weights };
    for (const key of keys) result[key] = even;
    result.recency += 100 - even * keys.length;
    return result;
  }

  const result = { ...weights };
  let assigned = 0;
  keys.forEach((key, index) => {
    if (index === keys.length - 1) {
      result[key] = Math.max(0, 100 - assigned);
    } else {
      const value = Math.round((weights[key] / total) * 100);
      result[key] = value;
      assigned += value;
    }
  });
  return result;
}

export function defaultSource(type: SourceConfig['type']): SourceConfig {
  return { type, enabled: true, companies: [], config: {} };
}

export const SOURCE_TYPES = [
  'greenhouse',
  'lever',
  'ashby',
  'rss',
  'hackernews',
] as const;

export function totalWeight(weights: ScoringWeights): number {
  return Object.values(weights).reduce((sum, value) => sum + value, 0);
}

export function issueLabel(issue: { path: (string | number)[]; message: string }): string {
  if (issue.path.length === 0) return issue.message;
  return `${issue.path.join('.')}: ${issue.message}`;
}

export function cloneConfig(config: SearchProfileConfig): SearchProfileConfig {
  return structuredClone(config);
}
