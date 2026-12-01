import type { ContentDraft } from '@workos/core';
import type { ArtifactFact } from './prompts.js';

export interface ContentBrandContext {
  audience?: string;
  positioning?: string;
  pillars?: string[];
  platforms?: string[];
  cadence?: string;
  guardrails?: string;
}

export interface ContentPromptInput {
  topic: string;
  platform: string;
  format: string;
  signal?: { title: string; body: string | null; url: string | null; source: string } | null;
  facts: ArtifactFact[];
  voiceSamples?: string[];
  brand?: ContentBrandContext;
}

export interface BuiltContentPrompt {
  system: string;
  user: string;
  task: string;
  promptVersion: string;
}

const PLATFORM_GUIDE: Record<string, string> = {
  linkedin: 'LinkedIn: 700–1,500 characters, short paragraphs, no hashtags unless the voice samples use them.',
  x: 'X/Twitter: keep the body under 1,200 characters. Use line breaks instead of a huge block.',
  instagram: 'Instagram: 400–900 characters, conversational, no links in the body.',
  threads: 'Threads: 300–800 characters, conversational.',
  blog: 'Blog: 400–1,200 words is too long for this field; write a 1,200-character excerpt with a clear point.',
  other: 'Keep it concise and platform-neutral.',
};

const FORMAT_GUIDE: Record<string, string> = {
  single: 'One post. No thread numbering.',
  thread: 'Write a thread as numbered parts separated by "\\n---\\n".',
  card: 'Write a caption for a visual card; the visual carries the headline.',
  reply: 'Write a reply to an ongoing conversation; stay specific and non-promotional.',
  article: 'Write a short article excerpt with a strong opening.',
};

export function buildContentPrompt(input: ContentPromptInput): BuiltContentPrompt {
  const facts = input.facts
    .slice(0, 40)
    .map(
      (fact) =>
        `- id: ${fact.id} | kind: ${fact.kind} | verified: ${fact.verified} | ${fact.key}: ${fact.value.slice(0, 600)}`,
    )
    .join('\n');

  const voice =
    input.voiceSamples && input.voiceSamples.length > 0
      ? input.voiceSamples.map((sample) => `---\n${sample.slice(0, 1200)}`).join('\n')
      : 'No voice samples supplied. Use a direct, specific, non-hype tone.';

  const system = [
    'You are a grounded social/content operator.',
    'HARD RULES:',
    '1. Every factual claim, metric, employer, date, or outcome must come from the supplied facts.',
    '2. Never invent numbers, results, client names, or quotes.',
    '3. Return factIds for the facts used. At least one is required.',
    '4. Match the supplied voice samples. Avoid generic hype, emoji spam, and fake vulnerability.',
    '5. Output valid JSON only: {"angle": string, "body": string, "expectedOutcome": {"metric": "impressions"|"likes"|"comments"|"saves"|"clicks"|"replies", "target": number}, "factIds": string[]}',
    '6. The body must be ready to post. No preamble like "Here is a post".',
    '7. Respect brand guardrails and avoid topics the brand has ruled out.',
    PLATFORM_GUIDE[input.platform] ?? PLATFORM_GUIDE.other,
    FORMAT_GUIDE[input.format] ?? FORMAT_GUIDE.single,
  ].join('\n');

  const brand = input.brand ?? {};
  const brandLines = [
    brand.audience ? `Audience: ${brand.audience}` : '',
    brand.positioning ? `Positioning: ${brand.positioning}` : '',
    brand.pillars && brand.pillars.length > 0 ? `Pillars: ${brand.pillars.join(', ')}` : '',
    brand.platforms && brand.platforms.length > 0 ? `Preferred platforms: ${brand.platforms.join(', ')}` : '',
    brand.cadence ? `Cadence: ${brand.cadence}` : '',
    brand.guardrails ? `Guardrails: ${brand.guardrails}` : '',
  ].filter(Boolean).join('\n');

  const user = [
    `TOPIC: ${input.topic}`,
    `PLATFORM: ${input.platform}`,
    `FORMAT: ${input.format}`,
    input.signal
      ? `SIGNAL\n${input.signal.title}\n${input.signal.source}${input.signal.url ? ` · ${input.signal.url}` : ''}\n${(input.signal.body ?? '').slice(0, 2500)}`
      : '',
    '',
    'BRAND CONTEXT',
    brandLines || 'No brand context supplied.',
    '',
    'VOICE SAMPLES',
    voice,
    '',
    'FACTS',
    facts || '- No facts available',
    '',
    'Choose one expectation metric and a realistic integer target. Return JSON only.',
  ].join('\n');

  return {
    system,
    user,
    task: 'content.draft',
    promptVersion: 'content.draft.v1',
  };
}

function tokens(value: string): string[] {
  return value.toLowerCase().split(/[^a-z0-9]+/).filter((token) => token.length > 3);
}

export function deterministicContentDraft(input: ContentPromptInput): ContentDraft {
  const topicText = `${input.topic} ${input.signal?.title ?? ''} ${input.signal?.body ?? ''}`.toLowerCase();
  const ranked = [...input.facts]
    .map((fact) => {
      const overlap = [...new Set(tokens(`${fact.key} ${fact.value}`))].filter((token) =>
        topicText.includes(token),
      ).length;
      return { fact, score: overlap + (fact.verified ? 2 : 0) };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 4)
    .map((entry) => entry.fact);

  const chosen = ranked.length > 0 ? ranked : input.facts.slice(0, 3);
  const angle = input.signal?.title?.slice(0, 180) ?? input.topic.slice(0, 180);
  const hook =
    input.format === 'thread'
      ? `${input.topic} — a short thread grounded in what actually happened.`
      : `${input.topic}: the part most teams skip.`;

  const lines = [
    hook,
    '',
    ...chosen.map((fact) => fact.value),
    '',
    'The pattern is simple: name the constraint, change one workflow, measure what moved.',
  ];

  const metric =
    input.platform === 'x' ? 'likes' : input.platform === 'instagram' ? 'saves' : 'saves';

  return {
    angle,
    body: lines.join('\n').slice(0, 4000),
    expectedOutcome: { metric, target: input.platform === 'x' ? 25 : 15 },
    factIds: chosen.map((fact) => fact.id),
  };
}
