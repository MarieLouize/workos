import { classifyJob, type ClassificationResult } from './classifier.js';
import { matchesRegions } from './geo.js';
import type { ScoringWeights, SearchProfileConfig } from './search-profile.js';

export type ScoreComponent = keyof ScoringWeights;

export interface ComponentScore {
  raw: number;
  weight: number;
  points: number;
  reason: string;
}

export interface ScoreJobInput {
  config: SearchProfileConfig;
  job: {
    title: string;
    body?: string;
    location?: string;
    salaryMin?: number | null;
    datePosted?: string | Date | null;
    tags?: string[];
  };
  profile?: {
    skills?: string[];
    targetTitles?: string[];
  };
  now?: Date;
}

export interface ScoreResult {
  score: number;
  breakdown: Record<ScoreComponent, ComponentScore>;
  matchedSkills: string[];
  hardExcluded: boolean;
  exclusionReasons: string[];
  classification: ClassificationResult;
}

const COMPONENTS: ScoreComponent[] = [
  'title',
  'skills',
  'seniority',
  'geo',
  'salary',
  'recency',
];

function normalize(value: string): string {
  return (value || '').toLowerCase().replace(/\s+/g, ' ').trim();
}

function includesTerm(haystack: string, term: string): boolean {
  return term.length > 0 && haystack.includes(term.toLowerCase());
}

function recencyRaw(datePosted: string | Date | null | undefined, maxAgeDays: number, now: Date): number {
  if (!datePosted) return 0.5;
  const posted = datePosted instanceof Date ? datePosted : new Date(datePosted);
  if (Number.isNaN(posted.getTime())) return 0.5;
  const ageDays = Math.max(0, (now.getTime() - posted.getTime()) / 86_400_000);
  if (ageDays <= maxAgeDays) return 1;
  if (ageDays <= maxAgeDays * 2) return 0.6;
  return 0.2;
}

/**
 * Deterministic fit score. Weights come from the search profile; the result is
 * reproducible and every component carries a human-readable reason.
 */
export function scoreJob(input: ScoreJobInput): ScoreResult {
  const { config, job, profile = {}, now = new Date() } = input;
  const title = normalize(job.title);
  const body = normalize(job.body ?? '');
  const text = `${title} ${body}`;

  const classification = classifyJob({
    config,
    title: job.title,
    body: job.body,
    location: job.location,
    tags: job.tags,
  });

  const exclusionReasons: string[] = [];

  for (const term of config.keywords.exclude) {
    if (includesTerm(text, term)) exclusionReasons.push(`Excluded keyword: "${term}"`);
  }
  for (const term of config.keywords.must) {
    if (!includesTerm(text, term)) exclusionReasons.push(`Missing required keyword: "${term}"`);
  }
  if (classification.seniority.included === false) {
    exclusionReasons.push(classification.seniority.reason);
  }
  if (config.locations.remoteOnly && !classification.geo.remote) {
    exclusionReasons.push('Profile requires remote roles.');
  }
  if (config.locations.excludeOnsite && classification.geo.onsite) {
    exclusionReasons.push('Profile excludes onsite/hybrid roles.');
  }
  if (!matchesRegions(classification.geo, config.locations.regions)) {
    exclusionReasons.push(
      `Regions ${classification.geo.regions.join(', ')} do not match the profile.`,
    );
  }

  const targetTitles = profile.targetTitles ?? [];
  const targetTitleMatch = targetTitles.some((target) => includesTerm(title, target));
  const titleRaw = classification.direction
    ? Math.max(0.6, classification.confidence)
    : targetTitleMatch
      ? 0.7
      : 0;

  const titleReason = classification.direction
    ? `Matched "${classification.label}" (${(classification.confidence * 100).toFixed(0)}% confidence)`
    : targetTitleMatch
      ? 'Title matches a target role'
      : 'No configured direction or target title matched';

  const skills = profile.skills ?? [];
  const matchedSkills = skills.filter((skill) => includesTerm(text, skill));
  const skillRaw =
    skills.length === 0
      ? 0.35
      : Math.min(1, matchedSkills.length / Math.min(5, skills.length));
  const skillsReason =
    skills.length === 0
      ? 'No profile skills configured; neutral score'
      : `${matchedSkills.length} of ${skills.length} profile skills found`;

  const seniorityRaw =
    classification.seniority.included === true
      ? 1
      : classification.seniority.included === null
        ? 0.6
        : 0;
  const seniorityReason = classification.seniority.reason;

  let geoRaw = 0.5;
  let geoReason = 'Location unclear';
  if (config.locations.remoteOnly && !classification.geo.remote) {
    geoRaw = 0;
    geoReason = 'Not remote';
  } else if (config.locations.excludeOnsite && classification.geo.onsite) {
    geoRaw = 0;
    geoReason = 'Onsite/hybrid role excluded';
  } else if (matchesRegions(classification.geo, config.locations.regions)) {
    geoRaw = 1;
    geoReason = `Regions ${classification.geo.regions.join(', ')} match the profile`;
  } else {
    geoRaw = 0;
    geoReason = `Regions ${classification.geo.regions.join(', ')} do not match the profile`;
  }

  const minSalary = config.filters.minSalary;
  let salaryRaw = 0.5;
  let salaryReason = 'No salary filter configured';
  if (minSalary !== null) {
    if (job.salaryMin == null) {
      salaryRaw = 0.4;
      salaryReason = 'Salary not listed';
    } else if (job.salaryMin >= minSalary) {
      salaryRaw = 1;
      salaryReason = `Salary meets the ${config.filters.currency} ${minSalary.toLocaleString()} minimum`;
    } else if (job.salaryMin >= minSalary * 0.9) {
      salaryRaw = 0.7;
      salaryReason = 'Salary is within 10% of the minimum';
    } else {
      salaryRaw = 0;
      salaryReason = 'Salary is below the configured minimum';
    }
  }

  const recency = recencyRaw(job.datePosted, config.filters.maxAgeDays, now);
  const recencyReason =
    recency === 1
      ? `Posted within ${config.filters.maxAgeDays} days`
      : recency === 0.5
        ? 'Posting date unknown'
        : 'Posting is older than the freshness window';

  const raws: Record<ScoreComponent, number> = {
    title: titleRaw,
    skills: skillRaw,
    seniority: seniorityRaw,
    geo: geoRaw,
    salary: salaryRaw,
    recency,
  };

  const reasons: Record<ScoreComponent, string> = {
    title: titleReason,
    skills: skillsReason,
    seniority: seniorityReason,
    geo: geoReason,
    salary: salaryReason,
    recency: recencyReason,
  };

  const breakdown = {} as Record<ScoreComponent, ComponentScore>;
  for (const component of COMPONENTS) {
    const weight = config.scoring[component];
    breakdown[component] = {
      raw: Number(raws[component].toFixed(3)),
      weight,
      points: Number((raws[component] * weight).toFixed(2)),
      reason: reasons[component],
    };
  }

  const score = Math.round(
    COMPONENTS.reduce((total, component) => total + breakdown[component].points, 0),
  );

  return {
    score: Math.max(0, Math.min(100, score)),
    breakdown,
    matchedSkills,
    hardExcluded: exclusionReasons.length > 0,
    exclusionReasons,
    classification,
  };
}
