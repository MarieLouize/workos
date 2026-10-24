import { describe, expect, it } from 'vitest';
import { auditArtifactContent, type GroundingFact } from '@workos/core';
import {
  DeterministicProvider,
  buildArtifactPrompt,
  createLlmProvider,
  deterministicArtifactContent,
  extractJsonObject,
  buildContentPrompt,
  deterministicContentDraft,
} from '../index.js';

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
    value: 'Administered Zendesk macros for a support team.',
    verified: true,
    evidence: null,
  },
];

const groundingFacts: GroundingFact[] = facts.map((fact) => ({
  ...fact,
  value: fact.value,
}));

const job = {
  title: 'Customer Success Manager',
  company: 'GitLab',
  location: 'Remote — EMEA',
  url: 'https://example.com/job',
  body: 'Own onboarding, renewals, and QBRs. Zendesk experience preferred.',
  direction: 'customer_success',
};

describe('provider seam', () => {
  it('falls back to deterministic when no key exists', async () => {
    const provider = createLlmProvider({ provider: 'openai' });
    expect(provider).toBeInstanceOf(DeterministicProvider);
    const result = await provider.complete({
      system: 'test',
      messages: [{ role: 'user', content: 'hello' }],
      maxTokens: 100,
      task: 'test',
      promptVersion: 'test.v1',
    });
    expect(result.fallback).toBe(true);
    expect(result.provider).toBe('deterministic');
  });
});

describe('prompt building', () => {
  it('includes fact ids and the JSON contract', () => {
    const prompt = buildArtifactPrompt({ kind: 'resume', job, facts });
    expect(prompt.system).toContain('factIds');
    expect(prompt.user).toContain(facts[0]!.id);
    expect(prompt.promptVersion).toBe('artifact.resume.v1');
    expect(prompt.user).toContain('Customer Success Manager');
  });

  it('extracts JSON from fenced model output', () => {
    const parsed = extractJsonObject('```json\n{"title":"x","sections":[]}\n```') as {
      title: string;
    };
    expect(parsed.title).toBe('x');
  });
});

describe('deterministic artifact', () => {
  it('produces fully cited content that passes the audit', () => {
    const content = deterministicArtifactContent({ kind: 'resume', job, facts });
    expect(content.sections.length).toBeGreaterThan(0);
    expect(content.sections[0]!.blocks[0]!.factIds.length).toBe(1);

    const report = auditArtifactContent(content, groundingFacts);
    expect(report.unsupported).toBe(0);
    expect(report.passes).toBe(true);
  });

  it('uses a greeting-only summary for cover letters', () => {
    const content = deterministicArtifactContent({ kind: 'cover_letter', job, facts });
    expect(content.summary).toBe('Dear Hiring Manager,');
  });
});

describe('content prompts', () => {
  it('builds a content prompt with platform and voice guidance', () => {
    const prompt = buildContentPrompt({
      topic: 'Onboarding support',
      platform: 'linkedin',
      format: 'single',
      facts,
      voiceSamples: ['I write plainly and avoid hype.'],
    });
    expect(prompt.promptVersion).toBe('content.draft.v1');
    expect(prompt.system).toContain('LinkedIn');
    expect(prompt.user).toContain(facts[0]!.id);
    expect(prompt.system).toContain('Never invent numbers');
  });

  it('produces a cited deterministic draft', () => {
    const draft = deterministicContentDraft({
      topic: 'Onboarding support',
      platform: 'linkedin',
      format: 'single',
      facts,
    });
    expect(draft.factIds.length).toBeGreaterThan(0);
    expect(draft.body.length).toBeGreaterThan(20);
    expect(draft.expectedOutcome.target).toBeGreaterThan(0);
  });
});
