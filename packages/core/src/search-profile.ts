import { z } from 'zod';

export const SENIORITY_LEVELS = [
  'intern',
  'entry',
  'junior',
  'mid',
  'senior',
  'lead',
  'principal',
  'director',
  'executive',
  'unspecified',
] as const;

export const GEO_REGIONS = ['worldwide', 'emea', 'africa', 'americas', 'apac'] as const;

export type SeniorityLevel = (typeof SENIORITY_LEVELS)[number];
export type GeoRegion = (typeof GEO_REGIONS)[number];

const keyword = z.string().trim().min(1).max(80);

export const directionConfigSchema = z.object({
  key: z.string().trim().regex(/^[a-z0-9_]+$/, 'Use lowercase letters, numbers, or underscores'),
  label: z.string().trim().min(1).max(80),
  enabled: z.boolean().default(true),
  titleKeywords: z.array(keyword).max(80).default([]),
  bodyKeywords: z.array(keyword).max(160).default([]),
  excludeKeywords: z.array(keyword).max(80).default([]),
  minScore: z.number().int().min(1).max(50).default(2),
});

export const customSeniorityPatternSchema = z.object({
  pattern: z.string().trim().min(1).max(120),
  level: z.enum(SENIORITY_LEVELS),
});

export const sourceConfigSchema = z.object({
  type: z.string().trim().min(1).max(40),
  enabled: z.boolean().default(true),
  companies: z.array(z.string().trim().min(1).max(120)).max(200).default([]),
  config: z.record(z.unknown()).default({}),
});

export const scoringWeightsSchema = z.object({
  title: z.number().int().min(0).max(100),
  skills: z.number().int().min(0).max(100),
  seniority: z.number().int().min(0).max(100),
  geo: z.number().int().min(0).max(100),
  salary: z.number().int().min(0).max(100),
  recency: z.number().int().min(0).max(100),
});

export const searchProfileConfigSchema = z
  .object({
    directions: z.array(directionConfigSchema).min(1, 'Add at least one direction').max(20),
    seniority: z
      .object({
        include: z.array(z.enum(SENIORITY_LEVELS)).default([]),
        exclude: z.array(z.enum(SENIORITY_LEVELS)).default([]),
        customPatterns: z.array(customSeniorityPatternSchema).max(50).default([]),
      })
      .default({ include: [], exclude: [], customPatterns: [] }),
    locations: z
      .object({
        remoteOnly: z.boolean().default(true),
        regions: z.array(z.enum(GEO_REGIONS)).min(1).default(['worldwide']),
        excludeOnsite: z.boolean().default(true),
        timezoneOverlapHours: z.number().int().min(0).max(24).default(4),
      })
      .default({
        remoteOnly: true,
        regions: ['worldwide'],
        excludeOnsite: true,
        timezoneOverlapHours: 4,
      }),
    keywords: z
      .object({
        must: z.array(keyword).max(80).default([]),
        nice: z.array(keyword).max(120).default([]),
        exclude: z.array(keyword).max(120).default([]),
      })
      .default({ must: [], nice: [], exclude: [] }),
    sources: z.array(sourceConfigSchema).max(50).default([]),
    scoring: scoringWeightsSchema,
    filters: z
      .object({
        minSalary: z.number().int().min(0).nullable().default(null),
        currency: z.string().trim().length(3).default('USD'),
        maxAgeDays: z.number().int().min(1).max(365).default(45),
      })
      .default({ minSalary: null, currency: 'USD', maxAgeDays: 45 }),
    schedule: z
      .object({
        cron: z.string().trim().min(1).max(80).default('0 7 * * *'),
        timezone: z.string().trim().min(1).max(80).default('UTC'),
        maxResults: z.number().int().min(1).max(1000).default(100),
      })
      .default({ cron: '0 7 * * *', timezone: 'UTC', maxResults: 100 }),
  })
  .superRefine((config, ctx) => {
    const keys = new Set<string>();
    for (const [index, direction] of config.directions.entries()) {
      if (keys.has(direction.key)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['directions', index, 'key'],
          message: `Duplicate direction key "${direction.key}"`,
        });
      }
      keys.add(direction.key);
    }

    const total =
      config.scoring.title +
      config.scoring.skills +
      config.scoring.seniority +
      config.scoring.geo +
      config.scoring.salary +
      config.scoring.recency;

    if (total !== 100) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['scoring'],
        message: `Scoring weights must total 100 (currently ${total})`,
      });
    }

    for (const [index, pattern] of config.seniority.customPatterns.entries()) {
      try {
        new RegExp(pattern.pattern, 'i');
      } catch {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['seniority', 'customPatterns', index, 'pattern'],
          message: 'Invalid regular expression',
        });
      }
    }

    const overlap = config.seniority.include.filter((level) =>
      config.seniority.exclude.includes(level),
    );
    if (overlap.length > 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['seniority'],
        message: `Seniority levels cannot be both included and excluded: ${overlap.join(', ')}`,
      });
    }
  });

export type DirectionConfig = z.infer<typeof directionConfigSchema>;
export type SourceConfig = z.infer<typeof sourceConfigSchema>;
export type ScoringWeights = z.infer<typeof scoringWeightsSchema>;
export type SearchProfileConfig = z.infer<typeof searchProfileConfigSchema>;

export function defaultSearchProfileConfig(): SearchProfileConfig {
  return searchProfileConfigSchema.parse({
    directions: [
      {
        key: 'customer_success',
        label: 'Customer Success & Operations',
        enabled: true,
        titleKeywords: [
          'customer success',
          'client success',
          'onboarding specialist',
          'implementation manager',
          'technical account manager',
          'account manager',
        ],
        bodyKeywords: ['retention', 'renewals', 'qbr', 'customer adoption', 'onboarding'],
        excludeKeywords: ['commission only', 'quota carrying'],
        minScore: 3,
      },
      {
        key: 'customer_support',
        label: 'Support & Technical Operations',
        enabled: true,
        titleKeywords: [
          'customer support',
          'technical support',
          'support engineer',
          'helpdesk',
          'help desk',
          'application support',
          'service desk',
        ],
        bodyKeywords: ['troubleshooting', 'ticketing', 'zendesk', 'incident', 'api support'],
        excludeKeywords: ['field service', 'desktop support'],
        minScore: 3,
      },
      {
        key: 'ai_ops',
        label: 'AI Operations & QA',
        enabled: true,
        titleKeywords: [
          'ai operations',
          'ai evaluator',
          'prompt engineer',
          'model evaluation',
          'ai trainer',
          'llm evaluation',
        ],
        bodyKeywords: ['rlhf', 'annotation', 'evals', 'ai quality', 'data labeling'],
        excludeKeywords: [],
        minScore: 3,
      },
      {
        key: 'web_docs',
        label: 'Web & Documentation Operations',
        enabled: true,
        titleKeywords: [
          'technical writer',
          'documentation',
          'docs specialist',
          'knowledge base',
          'information architect',
          'web content',
          'cms specialist',
        ],
        bodyKeywords: ['markdown', 'docs-as-code', 'api documentation', 'gitbook', 'confluence', 'webflow', 'wordpress'],
        excludeKeywords: ['grant writer', 'copywriter only'],
        minScore: 2,
      },
      {
        key: 'social_content',
        label: 'Social & Content Operations',
        enabled: true,
        titleKeywords: [
          'social media',
          'content strategist',
          'content operations',
          'community manager',
          'social media manager',
          'editorial',
        ],
        bodyKeywords: ['content calendar', 'copywriting', 'engagement', 'brand voice', 'campaigns'],
        excludeKeywords: ['commission only'],
        minScore: 2,
      },
    ],
    sources: [
      { type: 'greenhouse', enabled: true, companies: [], config: {} },
      { type: 'lever', enabled: true, companies: [], config: {} },
      { type: 'ashby', enabled: true, companies: [], config: {} },
    ],
    scoring: { title: 30, skills: 25, seniority: 15, geo: 20, salary: 5, recency: 5 },
  });
}
