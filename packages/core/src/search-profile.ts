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
  jobTitles: z
    .array(
      z.object({
        keyword,
        seniority: z.array(z.enum(SENIORITY_LEVELS)).default([]),
      }),
    )
    .max(80)
    .default([]),
  matchAllTitles: z.boolean().default(false),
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

export interface SourceCatalogEntry {
  type: string;
  label: string;
  description: string;
  enabled: boolean;
  companies?: string[];
  config?: Record<string, unknown>;
}

/**
 * Backend-managed source catalog. Users can see these sources but cannot
 * add, remove, or edit them from a search profile.
 */
export const SOURCE_CATALOG: SourceCatalogEntry[] = [
  {
    type: 'greenhouse',
    label: 'Greenhouse',
    description: 'Company ATS boards hosted on Greenhouse.',
    enabled: true,
    companies: ['canonical', 'gitlab', 'webflow', 'postman', 'figma', 'vercel', 'cloudflare', 'stripe', 'intercom', 'elastic', 'mozilla'],
  },
  {
    type: 'ashby',
    label: 'Ashby',
    description: 'Company ATS boards hosted on Ashby.',
    enabled: true,
    companies: ['linear', 'supabase'],
  },
  {
    type: 'lever',
    label: 'Lever',
    description: 'Company ATS boards hosted on Lever. Add company slugs in the backend catalog to enable.',
    enabled: false,
    companies: [],
  },
  {
    type: 'remotive',
    label: 'Remotive',
    description: 'Remote job aggregator across support, writing, marketing, operations, QA, AI, and more.',
    enabled: true,
  },
  {
    type: 'remoteok',
    label: 'RemoteOK',
    description: 'Remote job aggregator with public JSON feed.',
    enabled: true,
  },
  {
    type: 'arbeitnow',
    label: 'Arbeitnow',
    description: 'European remote job board API, filtered to remote listings.',
    enabled: true,
  },
  {
    type: 'jobicy',
    label: 'Jobicy',
    description: 'Remote job aggregator across support, content, marketing, dev, data, and regional feeds.',
    enabled: true,
  },
  {
    type: 'weworkremotely',
    label: 'We Work Remotely',
    description: 'Remote job RSS feeds across support, marketing, product, DevOps, frontend, backend, and design.',
    enabled: true,
  },
  {
    type: 'himalayas',
    label: 'Himalayas',
    description: 'Remote job aggregator with paginated public API.',
    enabled: true,
  },
  {
    type: 'hackernews',
    label: 'Hacker News',
    description: 'Latest “Ask HN: Who is hiring” thread comments.',
    enabled: true,
  },
];

export function sourceCatalogConfigs(): SourceConfig[] {
  return SOURCE_CATALOG.filter((entry) => entry.enabled).map((entry) => ({
    type: entry.type,
    enabled: true,
    companies: entry.companies ?? [],
    config: entry.config ?? {},
  }));
}

export function sourceIsUsable(source: SourceConfig): boolean {
  if (!source.enabled) return false;
  const companies = source.companies.map((value) => value.trim()).filter(Boolean);
  switch (source.type) {
    case 'hackernews':
      return true;
    case 'rss':
      return companies.some((value) => /^https?:\/\//i.test(value));
    case 'greenhouse':
    case 'lever':
    case 'ashby':
      return companies.length > 0;
    default:
      return false;
  }
}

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
      { type: 'hackernews', enabled: true, companies: [], config: {} },
      { type: 'greenhouse', enabled: false, companies: [], config: {} },
      { type: 'lever', enabled: false, companies: [], config: {} },
      { type: 'ashby', enabled: false, companies: [], config: {} },
    ],
    scoring: { title: 30, skills: 25, seniority: 15, geo: 20, salary: 5, recency: 5 },
  });
}

export const DEFAULT_EMEA_PROFILE_NAME = 'Default EMEA tech & support';

/**
 * Always-on system profile. It is not stored in search_profiles and does not
 * depend on any user profile or Hunt setting.
 */
export function defaultEmeaProfileConfig(): SearchProfileConfig {
  return searchProfileConfigSchema.parse({
    directions: [
      {
        key: 'tech_entry_mid',
        label: 'Tech & Support',
        enabled: true,
        titleKeywords: [
          'software engineer',
          'software developer',
          'frontend engineer',
          'front end engineer',
          'backend engineer',
          'full stack engineer',
          'full-stack engineer',
          'web developer',
          'mobile engineer',
          'ios engineer',
          'android engineer',
          'data engineer',
          'data analyst',
          'analytics engineer',
          'devops engineer',
          'site reliability engineer',
          'platform engineer',
          'cloud engineer',
          'qa engineer',
          'test engineer',
          'sdet',
          'it support',
          'technical support',
          'support engineer',
          'application support',
          'systems administrator',
          'network engineer',
          'security engineer',
          'security analyst',
          'product engineer',
          'solutions engineer',
          'integration engineer',
          'implementation engineer',
          'technical writer',
        ],
        bodyKeywords: [
          'javascript',
          'typescript',
          'python',
          'sql',
          'react',
          'node',
          'api',
          'aws',
          'azure',
          'gcp',
          'kubernetes',
          'docker',
          'terraform',
          'zendesk',
          'troubleshooting',
          'linux',
          'cybersecurity',
          'data pipeline',
        ],
        excludeKeywords: ['commission only', 'quota carrying', 'field service', 'unpaid'],
        minScore: 2,
      },
      {
        key: 'customer_support_entry_mid',
        label: 'Customer Support',
        enabled: true,
        titleKeywords: [
          'customer support',
          'customer service',
          'support specialist',
          'support representative',
          'support associate',
          'help desk',
          'helpdesk',
          'service desk',
          'customer success',
          'client success',
          'onboarding specialist',
          'implementation specialist',
          'technical account manager',
          'solutions consultant',
        ],
        bodyKeywords: [
          'tickets',
          'zendesk',
          'intercom',
          'sla',
          'customer satisfaction',
          'troubleshooting',
          'onboarding',
          'retention',
        ],
        excludeKeywords: ['commission only', 'quota carrying', 'field service', 'unpaid'],
        minScore: 2,
      },
      {
        key: 'emea_any_entry_mid',
        label: 'Any EMEA role',
        enabled: true,
        matchAllTitles: true,
        titleKeywords: [],
        bodyKeywords: [],
        excludeKeywords: ['commission only', 'unpaid'],
        minScore: 1,
      },
    ],
    seniority: {
      include: ['entry', 'junior', 'mid'],
      exclude: ['senior', 'lead', 'principal', 'director', 'executive'],
      customPatterns: [],
    },
    locations: {
      remoteOnly: true,
      regions: ['emea', 'africa'],
      excludeOnsite: true,
      timezoneOverlapHours: 2,
    },
    keywords: { must: [], nice: [], exclude: ['commission only', 'unpaid'] },
    sources: sourceCatalogConfigs(),
    scoring: { title: 35, skills: 20, seniority: 20, geo: 15, salary: 5, recency: 5 },
    schedule: { cron: '0 7 * * *', timezone: 'UTC', maxResults: 100 },
  });
}

export interface JobTitleConfig {
  keyword: string;
  seniority: SeniorityLevel[];
}

export function jobTitlesForDirection(direction: DirectionConfig): JobTitleConfig[] {
  if (direction.jobTitles.length > 0) return direction.jobTitles;
  return direction.titleKeywords.map((keyword) => ({ keyword, seniority: [] }));
}

export const DEFAULT_SEARCH_PROFILE_TEMPLATE_KEY = 'software_engineering' as const;

export type SearchProfileTemplateKey =
  | 'software_engineering'
  | 'technical_support'
  | 'web_app_development'
  | 'data_ai'
  | 'cloud_infrastructure'
  | 'security';

export interface SearchProfileTemplate {
  key: SearchProfileTemplateKey;
  name: string;
  description: string;
  config: SearchProfileConfig;
}

const TEMPLATE_SOURCES = [
  { type: 'hackernews', enabled: true, companies: [], config: {} },
  { type: 'greenhouse', enabled: false, companies: [], config: {} },
  { type: 'lever', enabled: false, companies: [], config: {} },
  { type: 'ashby', enabled: false, companies: [], config: {} },
];

const TEMPLATE_SCORING = { title: 30, skills: 25, seniority: 15, geo: 20, salary: 5, recency: 5 };

function templateConfig(directions: unknown[]): SearchProfileConfig {
  return searchProfileConfigSchema.parse({
    directions,
    sources: TEMPLATE_SOURCES,
    scoring: TEMPLATE_SCORING,
  });
}

export const SEARCH_PROFILE_TEMPLATES: SearchProfileTemplate[] = [
  {
    key: 'software_engineering',
    name: 'Software Engineering',
    description: 'Backend, platform/SRE, data, ML, security, and quality engineering roles.',
    config: templateConfig([
      {
        key: 'backend_engineering',
        label: 'Backend Engineering',
        enabled: true,
        titleKeywords: ['backend engineer', 'software engineer', 'server engineer', 'api engineer', 'backend developer'],
        bodyKeywords: ['distributed systems', 'microservices', 'apis', 'postgres', 'redis', 'kubernetes', 'docker', 'node', 'python', 'go', 'java'],
        excludeKeywords: ['commission only', 'sales'],
        minScore: 3,
      },
      {
        key: 'platform_sre',
        label: 'Platform, SRE & Infrastructure',
        enabled: true,
        titleKeywords: ['site reliability engineer', 'sre', 'devops engineer', 'platform engineer', 'infrastructure engineer', 'cloud engineer'],
        bodyKeywords: ['kubernetes', 'terraform', 'observability', 'prometheus', 'grafana', 'aws', 'gcp', 'ci/cd', 'incident response'],
        excludeKeywords: ['commission only'],
        minScore: 3,
      },
      {
        key: 'data_engineering',
        label: 'Data Engineering',
        enabled: true,
        titleKeywords: ['data engineer', 'analytics engineer', 'data platform engineer', 'etl developer'],
        bodyKeywords: ['sql', 'python', 'airflow', 'dbt', 'spark', 'warehouse', 'kafka', 'pipelines'],
        excludeKeywords: ['data entry', 'commission only'],
        minScore: 3,
      },
      {
        key: 'ml_engineering',
        label: 'ML & AI Engineering',
        enabled: true,
        titleKeywords: ['machine learning engineer', 'ml engineer', 'ai engineer', 'applied scientist', 'llm engineer'],
        bodyKeywords: ['pytorch', 'tensorflow', 'llm', 'rag', 'inference', 'model evaluation', 'mlops'],
        excludeKeywords: ['commission only'],
        minScore: 3,
      },
      {
        key: 'security_engineering',
        label: 'Security Engineering',
        enabled: true,
        titleKeywords: ['security engineer', 'application security engineer', 'cloud security engineer'],
        bodyKeywords: ['threat modeling', 'appsec', 'owasp', 'iam', 'vulnerability', 'incident response'],
        excludeKeywords: ['commission only'],
        minScore: 3,
      },
      {
        key: 'software_quality',
        label: 'Software Quality & Test',
        enabled: true,
        titleKeywords: ['software engineer in test', 'sdet', 'automation engineer', 'qa engineer'],
        bodyKeywords: ['test automation', 'playwright', 'cypress', 'selenium', 'ci', 'quality'],
        excludeKeywords: ['commission only'],
        minScore: 3,
      },
    ]),
  },
  {
    key: 'technical_support',
    name: 'Technical Support',
    description: 'Support engineering, customer support, solutions/implementation, and IT support roles.',
    config: templateConfig([
      {
        key: 'support_engineering',
        label: 'Support Engineering',
        enabled: true,
        titleKeywords: ['support engineer', 'technical support engineer', 'application support', 'production support', 'support analyst'],
        bodyKeywords: ['troubleshooting', 'sql', 'logs', 'zendesk', 'jira', 'api', 'incident', 'monitoring'],
        excludeKeywords: ['commission only'],
        minScore: 3,
      },
      {
        key: 'customer_support',
        label: 'Customer Support',
        enabled: true,
        titleKeywords: ['customer support specialist', 'customer support representative', 'support associate', 'help desk'],
        bodyKeywords: ['tickets', 'chat', 'email', 'sla', 'customer satisfaction'],
        excludeKeywords: ['commission only'],
        minScore: 2,
      },
      {
        key: 'solutions_implementation',
        label: 'Solutions & Implementation',
        enabled: true,
        titleKeywords: ['solutions engineer', 'implementation engineer', 'solutions consultant', 'technical account manager', 'onboarding specialist'],
        bodyKeywords: ['implementation', 'onboarding', 'integrations', 'apis', 'sql', 'configuration'],
        excludeKeywords: ['commission only'],
        minScore: 3,
      },
      {
        key: 'it_support',
        label: 'IT Support',
        enabled: true,
        titleKeywords: ['it support specialist', 'desktop support', 'service desk', 'helpdesk technician'],
        bodyKeywords: ['windows', 'macos', 'active directory', 'networking', 'hardware', 'ticketing'],
        excludeKeywords: ['commission only'],
        minScore: 2,
      },
    ]),
  },
  {
    key: 'web_app_development',
    name: 'Web & App Development',
    description: 'Frontend, full-stack, mobile, and web-platform development roles.',
    config: templateConfig([
      {
        key: 'frontend_engineering',
        label: 'Frontend Engineering',
        enabled: true,
        titleKeywords: ['frontend engineer', 'front-end developer', 'react developer', 'ui engineer', 'web developer'],
        bodyKeywords: ['react', 'next.js', 'typescript', 'javascript', 'css', 'tailwind', 'accessibility'],
        excludeKeywords: ['commission only'],
        minScore: 3,
      },
      {
        key: 'fullstack_engineering',
        label: 'Full-Stack Engineering',
        enabled: true,
        titleKeywords: ['full stack engineer', 'full-stack developer', 'software engineer web', 'product engineer'],
        bodyKeywords: ['react', 'node', 'typescript', 'postgres', 'api', 'aws'],
        excludeKeywords: ['commission only'],
        minScore: 3,
      },
      {
        key: 'mobile_engineering',
        label: 'Mobile Engineering',
        enabled: true,
        titleKeywords: ['mobile engineer', 'ios engineer', 'android engineer', 'react native developer', 'flutter developer'],
        bodyKeywords: ['swift', 'kotlin', 'react native', 'flutter', 'mobile', 'app store'],
        excludeKeywords: ['commission only'],
        minScore: 3,
      },
      {
        key: 'web_platform',
        label: 'Web Platforms & CMS',
        enabled: true,
        titleKeywords: ['wordpress developer', 'shopify developer', 'webflow developer', 'cms developer', 'web developer'],
        bodyKeywords: ['wordpress', 'shopify', 'webflow', 'php', 'cms', 'seo'],
        excludeKeywords: ['commission only'],
        minScore: 2,
      },
    ]),
  },
  {
    key: 'data_ai',
    name: 'Data & AI',
    description: 'Data engineering, analytics, data science, ML/AI engineering, and MLOps.',
    config: templateConfig([
      {
        key: 'data_engineering',
        label: 'Data Engineering',
        enabled: true,
        titleKeywords: ['data engineer', 'analytics engineer', 'data platform engineer', 'etl developer'],
        bodyKeywords: ['sql', 'python', 'airflow', 'dbt', 'spark', 'warehouse', 'kafka', 'pipelines'],
        excludeKeywords: ['data entry', 'commission only'],
        minScore: 3,
      },
      {
        key: 'analytics_engineering',
        label: 'Analytics Engineering',
        enabled: true,
        titleKeywords: ['analytics engineer', 'bi engineer', 'business intelligence engineer'],
        bodyKeywords: ['sql', 'dbt', 'looker', 'tableau', 'metrics', 'data modeling'],
        excludeKeywords: ['commission only'],
        minScore: 3,
      },
      {
        key: 'data_science',
        label: 'Data Science',
        enabled: true,
        titleKeywords: ['data scientist', 'decision scientist', 'applied scientist'],
        bodyKeywords: ['python', 'statistics', 'experimentation', 'causal inference', 'forecasting'],
        excludeKeywords: ['commission only'],
        minScore: 3,
      },
      {
        key: 'ml_engineering',
        label: 'ML & AI Engineering',
        enabled: true,
        titleKeywords: ['machine learning engineer', 'ml engineer', 'ai engineer', 'llm engineer', 'applied scientist'],
        bodyKeywords: ['pytorch', 'tensorflow', 'llm', 'rag', 'inference', 'model evaluation', 'mlops'],
        excludeKeywords: ['commission only'],
        minScore: 3,
      },
      {
        key: 'mlops_engineering',
        label: 'MLOps Engineering',
        enabled: true,
        titleKeywords: ['mlops engineer', 'machine learning platform engineer', 'ai platform engineer'],
        bodyKeywords: ['mlflow', 'kubeflow', 'feature store', 'model registry', 'inference', 'monitoring'],
        excludeKeywords: ['commission only'],
        minScore: 3,
      },
    ]),
  },
  {
    key: 'cloud_infrastructure',
    name: 'Cloud & Infrastructure',
    description: 'DevOps, SRE, platform, cloud, infrastructure, systems, and network roles.',
    config: templateConfig([
      {
        key: 'devops_engineering',
        label: 'DevOps Engineering',
        enabled: true,
        titleKeywords: ['devops engineer', 'release engineer', 'build engineer', 'ci/cd engineer'],
        bodyKeywords: ['ci/cd', 'jenkins', 'github actions', 'terraform', 'ansible', 'docker', 'kubernetes'],
        excludeKeywords: ['commission only'],
        minScore: 3,
      },
      {
        key: 'sre',
        label: 'Site Reliability Engineering',
        enabled: true,
        titleKeywords: ['site reliability engineer', 'sre', 'reliability engineer'],
        bodyKeywords: ['slo', 'observability', 'incident response', 'prometheus', 'grafana', 'kubernetes'],
        excludeKeywords: ['commission only'],
        minScore: 3,
      },
      {
        key: 'platform_engineering',
        label: 'Platform Engineering',
        enabled: true,
        titleKeywords: ['platform engineer', 'developer platform engineer', 'internal tools engineer'],
        bodyKeywords: ['kubernetes', 'developer experience', 'internal platform', 'terraform', 'observability'],
        excludeKeywords: ['commission only'],
        minScore: 3,
      },
      {
        key: 'cloud_engineering',
        label: 'Cloud Engineering',
        enabled: true,
        titleKeywords: ['cloud engineer', 'cloud infrastructure engineer', 'aws engineer', 'azure engineer', 'gcp engineer'],
        bodyKeywords: ['aws', 'azure', 'gcp', 'terraform', 'networking', 'iam', 'cost optimization'],
        excludeKeywords: ['commission only'],
        minScore: 3,
      },
      {
        key: 'systems_administration',
        label: 'Systems Administration',
        enabled: true,
        titleKeywords: ['systems administrator', 'system administrator', 'linux administrator', 'sysadmin'],
        bodyKeywords: ['linux', 'windows server', 'bash', 'networking', 'backup', 'monitoring'],
        excludeKeywords: ['commission only'],
        minScore: 2,
      },
      {
        key: 'network_engineering',
        label: 'Network Engineering',
        enabled: true,
        titleKeywords: ['network engineer', 'network administrator', 'network operations engineer'],
        bodyKeywords: ['tcp/ip', 'bgp', 'dns', 'firewalls', 'vpn', 'routing', 'switching'],
        excludeKeywords: ['commission only'],
        minScore: 3,
      },
    ]),
  },
  {
    key: 'security',
    name: 'Security',
    description: 'Application security, cloud security, security engineering, and security analysis roles.',
    config: templateConfig([
      {
        key: 'security_engineering',
        label: 'Security Engineering',
        enabled: true,
        titleKeywords: ['security engineer', 'information security engineer', 'cybersecurity engineer'],
        bodyKeywords: ['threat modeling', 'vulnerability management', 'iam', 'encryption', 'incident response'],
        excludeKeywords: ['commission only'],
        minScore: 3,
      },
      {
        key: 'application_security',
        label: 'Application Security',
        enabled: true,
        titleKeywords: ['application security engineer', 'appsec engineer', 'product security engineer'],
        bodyKeywords: ['owasp', 'sast', 'dast', 'secure code review', 'threat modeling', 'auth'],
        excludeKeywords: ['commission only'],
        minScore: 3,
      },
      {
        key: 'cloud_security',
        label: 'Cloud Security',
        enabled: true,
        titleKeywords: ['cloud security engineer', 'cloud security architect', 'security engineer cloud'],
        bodyKeywords: ['aws', 'azure', 'gcp', 'iam', 'cspm', 'kubernetes security', 'terraform'],
        excludeKeywords: ['commission only'],
        minScore: 3,
      },
      {
        key: 'security_analysis',
        label: 'Security Analysis & SOC',
        enabled: true,
        titleKeywords: ['security analyst', 'soc analyst', 'cybersecurity analyst'],
        bodyKeywords: ['siem', 'splunk', 'incident response', 'threat detection', 'triage'],
        excludeKeywords: ['commission only'],
        minScore: 2,
      },
    ]),
  },
];

function makeDirection(input: unknown): DirectionConfig {
  return directionConfigSchema.parse(input);
}

export const COMMON_DIRECTIONS: DirectionConfig[] = (() => {
  const byKey = new Map<string, DirectionConfig>();
  for (const template of SEARCH_PROFILE_TEMPLATES) {
    for (const direction of template.config.directions) {
      if (!byKey.has(direction.key)) byKey.set(direction.key, direction);
    }
  }

  const extras = [
    makeDirection({
      key: 'database_administration',
      label: 'Database Administration',
      titleKeywords: ['database administrator', 'dba', 'database engineer'],
      bodyKeywords: ['postgresql', 'mysql', 'sql server', 'oracle', 'backup', 'replication', 'performance tuning'],
      minScore: 3,
    }),
    makeDirection({
      key: 'embedded_engineering',
      label: 'Embedded Engineering',
      titleKeywords: ['embedded engineer', 'firmware engineer', 'embedded software engineer'],
      bodyKeywords: ['c', 'c++', 'rtos', 'microcontrollers', 'firmware', 'hardware'],
      minScore: 3,
    }),
    makeDirection({
      key: 'game_development',
      label: 'Game Development',
      titleKeywords: ['game developer', 'gameplay engineer', 'game programmer', 'unity developer', 'unreal developer'],
      bodyKeywords: ['unity', 'unreal', 'c#', 'c++', 'gameplay', 'graphics'],
      minScore: 3,
    }),
    makeDirection({
      key: 'product_engineering',
      label: 'Product Engineering',
      titleKeywords: ['product engineer', 'software engineer product', 'full stack product engineer'],
      bodyKeywords: ['react', 'typescript', 'node', 'postgres', 'product', 'experimentation'],
      minScore: 3,
    }),
    makeDirection({
      key: 'engineering_management',
      label: 'Engineering Management',
      titleKeywords: ['engineering manager', 'software engineering manager', 'head of engineering'],
      bodyKeywords: ['people management', 'hiring', 'team leadership', 'delivery', 'roadmap'],
      minScore: 3,
    }),
    makeDirection({
      key: 'technical_writing',
      label: 'Technical Writing',
      titleKeywords: ['technical writer', 'documentation engineer', 'developer advocate'],
      bodyKeywords: ['documentation', 'markdown', 'api docs', 'developer experience', 'tutorials'],
      minScore: 2,
    }),
    makeDirection({
      key: 'solutions_architecture',
      label: 'Solutions Architecture',
      titleKeywords: ['solutions architect', 'technical architect', 'integration architect'],
      bodyKeywords: ['architecture', 'integrations', 'apis', 'cloud', 'enterprise', 'pre-sales'],
      minScore: 3,
    }),
    makeDirection({
      key: 'integration_engineering',
      label: 'Integration Engineering',
      titleKeywords: ['integration engineer', 'api integration engineer', 'systems integration engineer'],
      bodyKeywords: ['apis', 'webhooks', 'etl', 'middleware', 'sql', 'message queues'],
      minScore: 3,
    }),
  ];

  for (const direction of extras) {
    if (!byKey.has(direction.key)) byKey.set(direction.key, direction);
  }

  return [...byKey.values()].sort((a, b) => a.label.localeCompare(b.label));
})();

export function searchProfileTemplateConfig(key: SearchProfileTemplateKey): SearchProfileConfig {
  const template = SEARCH_PROFILE_TEMPLATES.find((item) => item.key === key) ?? SEARCH_PROFILE_TEMPLATES[0]!;
  return searchProfileConfigSchema.parse(template.config);
}

export function searchProfileTemplateForTitles(titles: string[]): SearchProfileTemplateKey {
  const text = titles.join(' ').toLowerCase();
  if (/support|help ?desk|service desk|customer success|implementation|solutions engineer|technical account/.test(text)) {
    return 'technical_support';
  }
  if (/security|appsec|cyber|soc analyst|penetration|grc/.test(text)) {
    return 'security';
  }
  if (/data scientist|machine learning|ml engineer|ai engineer|data engineer|analytics engineer|mlops|llm/.test(text)) {
    return 'data_ai';
  }
  if (/devops|sre|site reliability|platform engineer|infrastructure|cloud engineer|systems administrator|network engineer/.test(text)) {
    return 'cloud_infrastructure';
  }
  if (/frontend|front-end|full ?stack|web developer|mobile|ios|android|react native|flutter|wordpress|shopify|webflow/.test(text)) {
    return 'web_app_development';
  }
  return 'software_engineering';
}
