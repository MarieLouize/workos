import { describe, expect, it } from 'vitest';
import {
  defaultSearchProfileConfig,
  defaultEmeaProfileConfig,
  searchProfileConfigSchema,
  classifyJob,
  detectSeniority,
  scoreJob,
  dedupeHash,
  dryRunPreview,
  PREVIEW_JOBS,
  artifactContentSchema,
  auditArtifactContent,
  renderArtifactMarkdown,
  parseContextText,
  planLimits,
  currentPeriodStart,
  remaining,
  contentDraftSchema,
  contentPreview,
  targetMet,
  defaultSearchProfileConfig as defaults,
  SEARCH_PROFILE_TEMPLATES,
  searchProfileTemplateConfig,
  searchProfileTemplateForTitles,
  classifyGeo,
  isEmeaFriendly,
  type SearchProfileConfig,
} from '../index.js';

describe('search profile config', () => {
  it('accepts the default profile', () => {
    const config = defaultSearchProfileConfig();
    expect(config.directions.length).toBeGreaterThan(0);
    expect(config.scoring.title + config.scoring.skills + config.scoring.seniority + config.scoring.geo + config.scoring.salary + config.scoring.recency).toBe(100);
  });

  it('ships valid focused templates', () => {
    expect(SEARCH_PROFILE_TEMPLATES.map((template) => template.key)).toEqual([
      'software_engineering',
      'technical_support',
      'web_app_development',
      'data_ai',
      'cloud_infrastructure',
      'security',
    ]);

    for (const template of SEARCH_PROFILE_TEMPLATES) {
      const config = searchProfileTemplateConfig(template.key);
      expect(config.directions.length).toBeGreaterThan(0);
      expect(
        config.scoring.title +
          config.scoring.skills +
          config.scoring.seniority +
          config.scoring.geo +
          config.scoring.salary +
          config.scoring.recency,
      ).toBe(100);
    }
  });

  it('applies per-job-title seniority', () => {
    const base = searchProfileTemplateConfig('software_engineering');
    const backend = base.directions.find((direction) => direction.key === 'backend_engineering')!;
    const config: SearchProfileConfig = {
      ...base,
      directions: [
        {
          ...backend,
          titleKeywords: ['backend engineer'],
          jobTitles: [{ keyword: 'backend engineer', seniority: ['mid', 'senior'] }],
        },
      ],
    };

    const junior = classifyJob({
      config,
      title: 'Junior Backend Engineer',
      body: 'Build microservices and APIs.',
    });
    expect(junior.direction).toBe('backend_engineering');
    expect(junior.seniority.included).toBe(false);
    expect(junior.seniority.reason).toContain('not allowed for job title');

    const mid = classifyJob({
      config,
      title: 'Senior Backend Engineer',
      body: 'Build microservices and APIs.',
    });
    expect(mid.seniority.included).toBe(true);
  });

  it('selects a template from target titles', () => {
    expect(searchProfileTemplateForTitles(['Support Engineer'])).toBe('technical_support');
    expect(searchProfileTemplateForTitles(['Frontend Engineer'])).toBe('web_app_development');
    expect(searchProfileTemplateForTitles(['Backend Engineer'])).toBe('software_engineering');
    expect(searchProfileTemplateForTitles(['Data Engineer'])).toBe('data_ai');
    expect(searchProfileTemplateForTitles(['DevOps Engineer'])).toBe('cloud_infrastructure');
    expect(searchProfileTemplateForTitles(['Application Security Engineer'])).toBe('security');
  });

  it('rejects weights that do not total 100', () => {
    const config = defaults();
    const result = searchProfileConfigSchema.safeParse({
      ...config,
      scoring: { ...config.scoring, title: 10 },
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.some((issue) => issue.message.includes('total 100'))).toBe(true);
    }
  });

  it('rejects duplicate direction keys', () => {
    const config = defaults();
    const duplicate = { ...config.directions[0]!, key: config.directions[0]!.key };
    const result = searchProfileConfigSchema.safeParse({
      ...config,
      directions: [config.directions[0]!, duplicate],
    });
    expect(result.success).toBe(false);
  });

  it('rejects seniority levels in both include and exclude', () => {
    const config = defaults();
    const result = searchProfileConfigSchema.safeParse({
      ...config,
      seniority: { include: ['intern', 'entry'], exclude: ['entry'], customPatterns: [] },
    });
    expect(result.success).toBe(false);
  });
});

describe('default EMEA profile', () => {
  it('is always entry-to-mid, EMEA-focused, and allows any EMEA role', () => {
    const config = defaultEmeaProfileConfig();

    expect(config.seniority.include).toEqual(['entry', 'junior', 'mid']);
    expect(config.locations.regions).toEqual(['emea', 'africa']);
    expect(config.locations.remoteOnly).toBe(true);
    expect(config.directions.some((direction) => direction.matchAllTitles)).toBe(true);

    const nonTech = classifyJob({
      config,
      title: 'Office Manager',
      location: 'Remote - EMEA',
    });
    expect(nonTech.direction).toBe('emea_any_entry_mid');

    const senior = scoreJob({
      config,
      job: { title: 'Senior Office Manager', location: 'Remote - EMEA' },
    });
    expect(senior.hardExcluded).toBe(true);
  });

  it('keeps only EMEA-friendly geographies', () => {
    expect(isEmeaFriendly(classifyGeo('Remote - EMEA'))).toBe(true);
    expect(isEmeaFriendly(classifyGeo('Remote - Worldwide'))).toBe(true);
    expect(isEmeaFriendly(classifyGeo('Lagos, Nigeria'))).toBe(true);
    expect(isEmeaFriendly(classifyGeo('Remote - US only'))).toBe(false);
    expect(isEmeaFriendly(classifyGeo('New York, USA'))).toBe(false);
  });
});

describe('classification', () => {
  it('classifies by weighted title terms', () => {
    const config = defaults();
    const result = classifyJob({
      config,
      title: 'Customer Success Manager',
      body: 'Own onboarding, renewals, and QBRs for enterprise accounts.',
      location: 'Remote - EMEA',
    });

    expect(result.direction).toBe('customer_success');
    expect(result.confidence).toBeGreaterThan(0.5);
    expect(result.scores.find((score) => score.key === 'customer_success')?.evidence.length).toBeGreaterThan(0);
    expect(result.geo.regions).toContain('emea');
  });

  it('never guesses when nothing passes the threshold', () => {
    const config = defaults();
    const result = classifyJob({
      config,
      title: 'Senior Gardener',
      body: 'Maintain grounds and landscaping.',
    });
    expect(result.direction).toBeNull();
  });

  it('honors per-direction exclusions and explains them', () => {
    const config = defaults();
    const result = classifyJob({
      config,
      title: 'Customer Success Manager - Commission Only',
      body: 'Hunt new logos with a quota.',
    });
    const cs = result.scores.find((score) => score.key === 'customer_success');
    expect(cs?.rejectedBy).toContain('commission only');
    expect(result.direction).not.toBe('customer_success');
  });
});

describe('seniority', () => {
  it('detects entry and senior levels', () => {
    const config = defaults();
    expect(detectSeniority('Junior Support Engineer', config).level).toBe('junior');
    expect(detectSeniority('Senior Customer Success Manager', config).level).toBe('senior');
    expect(detectSeniority('Head of Support', config).level).toBe('executive');
  });

  it('marks excluded levels', () => {
    const config = defaults();
    const scoped: SearchProfileConfig = {
      ...config,
      seniority: { include: ['entry', 'junior'], exclude: [], customPatterns: [] },
    };
    const result = detectSeniority('Senior Customer Success Manager', scoped);
    expect(result.included).toBe(false);
  });

  it('supports custom patterns', () => {
    const config = defaults();
    const custom: SearchProfileConfig = {
      ...config,
      seniority: {
        include: [],
        exclude: [],
        customPatterns: [{ pattern: '\\bassociate\\b', level: 'entry' }],
      },
    };
    expect(detectSeniority('Associate Support Engineer', custom).level).toBe('entry');
  });
});

describe('scoring', () => {
  it('scores a strong match above a weak match', () => {
    const config = defaults();
    const profile = {
      skills: ['customer success', 'onboarding', 'zendesk', 'sql', 'qbr'],
      targetTitles: ['customer success manager'],
    };

    const strong = scoreJob({
      config,
      profile,
      job: {
        title: 'Customer Success Manager',
        body: 'Remote EMEA role focused on onboarding, QBRs, retention, and Zendesk.',
        location: 'Remote - EMEA',
        salaryMin: 60000,
        datePosted: new Date(),
      },
    });

    const weak = scoreJob({
      config,
      profile,
      job: {
        title: 'Senior Sales Director',
        body: 'Onsite in New York. Quota carrying.',
        location: 'New York, onsite',
        salaryMin: 40000,
        datePosted: new Date(Date.now() - 120 * 86_400_000),
      },
    });

    expect(strong.score).toBeGreaterThan(weak.score);
    expect(strong.hardExcluded).toBe(false);
    expect(weak.hardExcluded).toBe(true);
  });

  it('hard-excludes geo-restricted roles', () => {
    const result = scoreJob({
      config: defaults(),
      job: {
        title: 'Prompt Engineer',
        body: 'Must reside in the United States.',
        location: 'Remote — US only',
      },
    });
    expect(result.hardExcluded).toBe(true);
    expect(result.exclusionReasons.some((reason) => reason.toLowerCase().includes('region'))).toBe(true);
  });

  it('exposes a complete weighted breakdown', () => {
    const result = scoreJob({
      config: defaults(),
      job: { title: 'Customer Support Engineer', location: 'Remote', body: 'troubleshooting APIs' },
    });
    const components = Object.keys(result.breakdown);
    expect(components).toEqual(['title', 'skills', 'seniority', 'geo', 'salary', 'recency']);
    const points = Object.values(result.breakdown).reduce((total, item) => total + item.points, 0);
    expect(result.score).toBe(Math.round(points));
  });
});

describe('dedupe', () => {
  it('normalizes legal suffixes, punctuation, and seniority', async () => {
    const a = await dedupeHash({ company: 'Acme, Inc.', title: 'Senior Customer Success Manager', location: 'Remote - EMEA' });
    const b = await dedupeHash({ company: 'Acme LLC', title: 'Customer Success Manager', location: 'EMEA' });
    expect(a).toBe(b);
  });

  it('separates different companies and titles', async () => {
    const a = await dedupeHash({ company: 'Acme', title: 'Customer Success Manager' });
    const b = await dedupeHash({ company: 'Globex', title: 'Customer Success Manager' });
    expect(a).not.toBe(b);
  });
});

describe('dry run', () => {
  it('previews bundled fixtures with counts and explanations', () => {
    const summary = dryRunPreview({ config: defaults(), limit: 5 });
    expect(summary.total).toBe(PREVIEW_JOBS.length);
    expect(summary.matched).toBeGreaterThan(0);
    expect(summary.samples.length).toBeLessThanOrEqual(5);
    expect(summary.samples[0]!.score).toBeGreaterThan(0);
    expect(summary.byDirection.length).toBeGreaterThan(0);
    expect(summary.samples[0]!.evidence.length).toBeGreaterThan(0);
  });

  it('is deterministic for a fixed clock', () => {
    const now = new Date('2026-10-20T12:00:00Z');
    const a = dryRunPreview({ config: defaults(), now });
    const b = dryRunPreview({ config: defaults(), now });
    expect(a).toEqual(b);
  });

  it('respects a narrowed seniority configuration', () => {
    const config = defaults();
    const scoped: SearchProfileConfig = {
      ...config,
      seniority: { include: ['intern', 'entry', 'junior'], exclude: [], customPatterns: [] },
    };
    const summary = dryRunPreview({ config: scoped, now: new Date('2026-10-20T12:00:00Z') });
    const senior = summary.excludedSamples.some((row) =>
      row.exclusionReasons.some((reason) => reason.toLowerCase().includes('senior')),
    );
    expect(senior).toBe(true);
  });
});

describe('artifact content and grounding', () => {
  const facts = [
    {
      id: '11111111-1111-4111-8111-111111111111',
      kind: 'experience',
      key: 'Recovered abandoned signups',
      value: 'Recovered 61.4% of abandoned signups within 48 hours using support outreach.',
      verified: true,
      evidence: 'AcePadi proof',
    },
    {
      id: '22222222-2222-4222-8222-222222222222',
      kind: 'skill',
      key: 'Zendesk',
      value: 'Administered Zendesk and wrote macros for a support team.',
      verified: false,
      evidence: null,
    },
  ];

  function content(overrides?: Partial<{ text: string; factIds: string[] }>) {
    return artifactContentSchema.parse({
      title: 'Tailored resume',
      summary: 'Support operations candidate.',
      sections: [
        {
          title: 'Experience',
          blocks: [
            {
              text: overrides?.text ?? 'Recovered 61.4% of abandoned signups within 48 hours through support outreach.',
              factIds: overrides?.factIds ?? [facts[0]!.id],
            },
          ],
        },
      ],
    });
  }

  it('renders markdown from structured content', () => {
    const markdown = renderArtifactMarkdown(content());
    expect(markdown).toContain('# Tailored resume');
    expect(markdown).toContain('## Experience');
    expect(markdown).toContain('- Recovered 61.4%');
  });

  it('supports a claim that cites a verified, matching fact', () => {
    const report = auditArtifactContent(content(), facts);
    expect(report.claims[0]!.support).toBe('supported');
    expect(report.passes).toBe(true);
    expect(report.passRate).toBe(1);
  });

  it('blocks claims with no citations', () => {
    const report = auditArtifactContent(content({ factIds: [] }), facts);
    expect(report.claims[0]!.support).toBe('unsupported');
    expect(report.passes).toBe(false);
  });

  it('blocks uncited numbers', () => {
    const report = auditArtifactContent(
      content({ text: 'Recovered 92% of abandoned signups within 48 hours through support outreach.' }),
      facts,
    );
    expect(report.claims[0]!.support).toBe('unsupported');
    expect(report.claims[0]!.note).toContain('Uncited number');
  });

  it('marks unverified citations as weak', () => {
    const report = auditArtifactContent(
      content({
        text: 'Administered Zendesk and wrote macros for a support team.',
        factIds: [facts[1]!.id],
      }),
      facts,
    );
    expect(report.claims[0]!.support).toBe('weak');
    expect(report.passes).toBe(true);
  });
});

describe('context import', () => {
  it('extracts sections, bullets, and comma-separated skills', () => {
    const text = `
Jane Doe
jane@example.com

Skills: Customer Success, Zendesk, SQL, Onboarding

Experience
- Recovered 61.4% of abandoned signups within 48 hours.
- Built onboarding checklists that reduced time-to-value from 5 days to under 24 hours.

Education
B.Sc. Computer Science, University of Ibadan
`;
    const facts = parseContextText(text, 'resume');
    const skills = facts.filter((fact) => fact.kind === 'skill').map((fact) => fact.value);
    expect(skills).toContain('Zendesk');
    expect(skills).toContain('SQL');
    expect(facts.some((fact) => fact.kind === 'experience' && fact.value.includes('61.4%'))).toBe(true);
    expect(facts.some((fact) => fact.kind === 'education')).toBe(true);
    expect(facts.every((fact) => fact.verified === false)).toBe(true);
    expect(facts.every((fact) => fact.evidence.includes('resume'))).toBe(true);
  });

  it('ignores contact lines', () => {
    const facts = parseContextText('jane@example.com\nhttps://github.com/jane\n- Built a support knowledge base for 120 users.');
    expect(facts.some((fact) => fact.value.includes('@'))).toBe(false);
    expect(facts.length).toBe(1);
  });
});

describe('plans and usage windows', () => {
  it('returns plan limits with a safe default', () => {
    expect(planLimits('pro').runsPerMonth).toBe(200);
    expect(planLimits('unknown').members).toBe(3);
  });

  it('uses the UTC month start', () => {
    expect(currentPeriodStart(new Date('2026-10-22T23:59:00Z'))).toBe('2026-10-01');
    expect(currentPeriodStart(new Date('2026-01-01T00:00:00Z'))).toBe('2026-01-01');
  });

  it('never returns negative remaining usage', () => {
    expect(remaining(10, 14)).toBe(0);
    expect(remaining(10, 4)).toBe(6);
  });
});

describe('content drafts', () => {
  it('validates a grounded draft', () => {
    const draft = contentDraftSchema.parse({
      angle: 'Onboarding is a support problem',
      body: 'Most onboarding failures are support failures in disguise. We recovered 61.4% of abandoned signups within 48 hours.',
      expectedOutcome: { metric: 'saves', target: 20 },
      factIds: ['11111111-1111-4111-8111-111111111111'],
    });
    expect(draft.expectedOutcome.metric).toBe('saves');
    expect(contentPreview(draft.body)).toContain('onboarding');
  });

  it('rejects drafts without citations', () => {
    const result = contentDraftSchema.safeParse({
      angle: 'x',
      body: 'A body that is long enough to pass the minimum length check.',
      expectedOutcome: { metric: 'saves', target: 20 },
      factIds: [],
    });
    expect(result.success).toBe(false);
  });

  it('computes target attainment', () => {
    expect(targetMet({ metric: 'saves', target: 20 }, { saves: 22 })).toBe(true);
    expect(targetMet({ metric: 'saves', target: 20 }, { saves: 4 })).toBe(false);
    expect(targetMet(null, { saves: 100 })).toBe(false);
  });
});
