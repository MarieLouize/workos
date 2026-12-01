import type { JobTitleConfig, SeniorityLevel, SearchProfileConfig } from './search-profile.js';

interface SeniorityPattern {
  level: SeniorityLevel;
  pattern: RegExp;
  source: 'builtin' | 'custom';
}

const BUILTIN_PATTERNS: SeniorityPattern[] = [
  { level: 'intern', pattern: /\b(intern|internship)\b/i, source: 'builtin' },
  { level: 'executive', pattern: /\b(chief|ceo|cto|coo|cfo|vp|vice president|head of)\b/i, source: 'builtin' },
  { level: 'director', pattern: /\bdirector\b/i, source: 'builtin' },
  { level: 'principal', pattern: /\bprincipal\b/i, source: 'builtin' },
  { level: 'lead', pattern: /\b(lead|team lead|tech lead|team leader)\b/i, source: 'builtin' },
  { level: 'senior', pattern: /\b(senior|sr\.?|snr)\b/i, source: 'builtin' },
  { level: 'mid', pattern: /\b(mid[- ]?level|intermediate|ii)\b/i, source: 'builtin' },
  { level: 'junior', pattern: /\b(junior|jr\.?|graduate|grad)\b/i, source: 'builtin' },
  { level: 'entry', pattern: /\b(entry[- ]?level|entry|associate|trainee|apprentice)\b/i, source: 'builtin' },
];

export interface SeniorityResult {
  level: SeniorityLevel;
  included: boolean | null;
  matchedPattern: string | null;
  reason: string;
}

function compileCustom(config: SearchProfileConfig): SeniorityPattern[] {
  const patterns: SeniorityPattern[] = [];
  for (const custom of config.seniority.customPatterns) {
    try {
      patterns.push({ level: custom.level, pattern: new RegExp(custom.pattern, 'i'), source: 'custom' });
    } catch {
      // Invalid custom patterns are rejected by the config schema. Ignore here.
    }
  }
  return patterns;
}

export function detectSeniority(
  title: string,
  config: SearchProfileConfig,
  jobTitles?: JobTitleConfig[],
): SeniorityResult {
  const text = (title || '').trim();
  const normalized = text.toLowerCase();
  const custom = compileCustom(config);
  const all = [...custom, ...BUILTIN_PATTERNS];

  let detected: SeniorityLevel = 'unspecified';
  let matched: string | null = null;

  for (const entry of all) {
    if (entry.pattern.test(text)) {
      detected = entry.level;
      matched = entry.pattern.source;
      break;
    }
  }

  const matchedJobTitle = jobTitles
    ?.filter((item) => item.keyword && normalized.includes(item.keyword.toLowerCase()))
    .sort((a, b) => b.keyword.length - a.keyword.length)[0];
  const allowedForTitle = matchedJobTitle?.seniority ?? [];

  if (detected === 'unspecified') {
    if (allowedForTitle.length > 0) {
      return {
        level: detected,
        included: null,
        matchedPattern: null,
        reason: `Seniority not stated; "${matchedJobTitle?.keyword}" allows ${allowedForTitle.join(', ')}.`,
      };
    }
    if (config.seniority.include.length > 0) {
      return {
        level: detected,
        included: null,
        matchedPattern: null,
        reason: 'Seniority not stated; needs review against the included levels.',
      };
    }
    return {
      level: detected,
      included: null,
      matchedPattern: null,
      reason: 'Seniority not stated.',
    };
  }

  if (config.seniority.exclude.includes(detected)) {
    return {
      level: detected,
      included: false,
      matchedPattern: matched,
      reason: `"${detected}" is excluded by this profile.`,
    };
  }

  if (allowedForTitle.length > 0) {
    if (!allowedForTitle.includes(detected)) {
      return {
        level: detected,
        included: false,
        matchedPattern: matched,
        reason: `"${detected}" is not allowed for job title "${matchedJobTitle?.keyword}".`,
      };
    }
    return {
      level: detected,
      included: true,
      matchedPattern: matched,
      reason: `"${detected}" is allowed for job title "${matchedJobTitle?.keyword}".`,
    };
  }

  if (config.seniority.include.length > 0 && !config.seniority.include.includes(detected)) {
    return {
      level: detected,
      included: false,
      matchedPattern: matched,
      reason: `"${detected}" is not in the included seniority levels.`,
    };
  }

  return {
    level: detected,
    included: true,
    matchedPattern: matched,
    reason: `"${detected}" is included by this profile.`,
  };
}
