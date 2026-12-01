import type { SearchProfileConfig } from './search-profile.js';
import { classifyGeo, type GeoResult } from './geo.js';
import { detectSeniority, type SeniorityResult } from './seniority.js';

export interface Evidence {
  field: 'title' | 'body' | 'tags';
  term: string;
  weight: number;
}

export interface DirectionScore {
  key: string;
  label: string;
  score: number;
  titleScore: number;
  confidence: number;
  evidence: Evidence[];
  rejectedBy: string[];
}

export interface ClassificationResult {
  direction: string | null;
  label: string | null;
  confidence: number;
  scores: DirectionScore[];
  seniority: SeniorityResult;
  geo: GeoResult;
  excluded: boolean;
  excludedBy: string[];
}

export interface ClassifyInput {
  config: SearchProfileConfig;
  title: string;
  body?: string;
  location?: string;
  tags?: string[];
}

function normalize(value: string): string {
  return (value || '').toLowerCase().replace(/\s+/g, ' ').trim();
}

function contains(haystack: string, needle: string): boolean {
  if (!needle) return false;
  return haystack.includes(needle.toLowerCase());
}

/**
 * Deterministic, explainable classifier.
 * Order of precedence: hard excludes -> weighted title/body/tags -> minScore -> confidence.
 */
export function classifyJob(input: ClassifyInput): ClassificationResult {
  const title = normalize(input.title);
  const body = normalize(input.body ?? '');
  const tags = normalize((input.tags ?? []).join(' '));

  const scores: DirectionScore[] = [];

  for (const direction of input.config.directions) {
    if (!direction.enabled) continue;

    const rejectedBy: string[] = [];
    for (const term of direction.excludeKeywords) {
      if (contains(title, term) || contains(body, term) || contains(tags, term)) {
        rejectedBy.push(term);
      }
    }

    const evidence: Evidence[] = [];
    let titleScore = 0;
    let bodyScore = 0;

    for (const term of direction.titleKeywords) {
      if (contains(title, term)) {
        evidence.push({ field: 'title', term, weight: 3 });
        titleScore += 3;
      }
    }

    for (const term of direction.bodyKeywords) {
      if (contains(body, term)) {
        evidence.push({ field: 'body', term, weight: 1 });
        bodyScore += 1;
      }
    }

    for (const term of direction.titleKeywords) {
      if (!contains(title, term) && contains(tags, term)) {
        evidence.push({ field: 'tags', term, weight: 2 });
        bodyScore += 2;
      }
    }

    if (direction.matchAllTitles && titleScore === 0) {
      evidence.push({ field: 'title', term: 'Any role', weight: 1 });
      titleScore = 1;
    }

    const score = rejectedBy.length > 0 ? 0 : titleScore + bodyScore;
    const confidence = score === 0 ? 0 : score / (score + 2);

    scores.push({
      key: direction.key,
      label: direction.label,
      score,
      titleScore,
      confidence: Number(confidence.toFixed(3)),
      evidence,
      rejectedBy,
    });
  }

  const eligible = scores.filter((entry) => entry.rejectedBy.length === 0);
  const ranked = [...eligible].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return b.titleScore - a.titleScore;
  });
  const allScores = [...scores].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return b.titleScore - a.titleScore;
  });

  const best = ranked[0];
  const directionConfig = best
    ? input.config.directions.find((direction) => direction.key === best.key)
    : undefined;
  const passesThreshold = Boolean(best && directionConfig && best.score >= directionConfig.minScore);

  const excludedBy = scores.flatMap((entry) =>
    entry.rejectedBy.map((term) => `${entry.key}: ${term}`),
  );

  return {
    direction: passesThreshold && best ? best.key : null,
    label: passesThreshold && best ? best.label : null,
    confidence: passesThreshold && best ? best.confidence : 0,
    scores: allScores,
    seniority: detectSeniority(
      input.title,
      input.config,
      input.config.directions.flatMap((direction) => direction.jobTitles),
    ),
    geo: classifyGeo(input.location ?? '', input.body ?? ''),
    excluded: excludedBy.length > 0 && eligible.length === 0,
    excludedBy,
  };
}
