import type { ArtifactKind } from '@workos/core';

export interface ArtifactFact {
  id: string;
  kind: string;
  key: string;
  value: string;
  verified: boolean;
  evidence?: string | null;
}

export interface ArtifactJobInput {
  title: string;
  company: string;
  location: string | null;
  url: string | null;
  body: string | null;
  direction: string | null;
}

const KIND_INSTRUCTIONS: Record<ArtifactKind, string> = {
  resume:
    'Produce a tailored resume. Keep 2–4 sections. Each bullet must be a single past-tense achievement or responsibility grounded in cited facts. Do not add a skills list unless facts support it.',
  cover_letter:
    'Produce a concise cover letter. The summary field is a greeting only (for example "Dear Hiring Manager,"). Put all substantive claims in sections/blocks, each citing facts. 3–6 blocks maximum.',
  form_answer:
    'Answer the screening question directly. Use 2–5 grounded blocks. No preamble, no invented examples.',
  outreach:
    'Write a short, specific outreach message. Every claim about the sender must cite facts. Do not pretend familiarity with the recipient.',
};

export interface ArtifactPromptInput {
  kind: ArtifactKind;
  job: ArtifactJobInput;
  facts: ArtifactFact[];
  question?: string;
  baseContent?: unknown;
}

export interface BuiltPrompt {
  system: string;
  user: string;
  task: string;
  promptVersion: string;
}

export function buildArtifactPrompt(input: ArtifactPromptInput): BuiltPrompt {
  const facts = input.facts
    .slice(0, 60)
    .map(
      (fact) =>
        `- id: ${fact.id} | kind: ${fact.kind} | verified: ${fact.verified} | ${fact.key}: ${fact.value.slice(0, 700)}${fact.evidence ? ` | evidence: ${fact.evidence}` : ''}`,
    )
    .join('\n');

  const system = [
    'You write career artifacts for a job seeker.',
    'HARD RULES:',
    '1. Use ONLY the facts supplied. Never invent employers, dates, metrics, tools, or outcomes.',
    '2. Every block must cite one or more factIds from the supplied list. A block with no cited fact will be rejected.',
    '3. Do not put numbers in a block unless those exact numbers appear in the cited facts.',
    '4. Tailor wording to the job, but keep the underlying facts identical.',
    '5. Output valid JSON only, with no markdown fences or commentary.',
    'JSON shape: {"title": string, "summary": string, "sections": [{"title": string, "blocks": [{"text": string, "factIds": string[]}]}]}',
    KIND_INSTRUCTIONS[input.kind],
  ].join('\n');

  const user = [
    `JOB`,
    `Title: ${input.job.title}`,
    `Company: ${input.job.company}`,
    `Location: ${input.job.location ?? 'unknown'}`,
    `Direction: ${input.job.direction ?? 'unknown'}`,
    `Listing:`,
    (input.job.body ?? '').slice(0, 6000),
    '',
    input.question ? `SCREENING QUESTION\n${input.question}\n` : '',
    'CANDIDATE FACTS',
    facts || '- No facts available',
    '',
    input.baseContent
      ? `The user asked for a revision of this prior draft. Improve it without adding facts:\n${JSON.stringify(input.baseContent).slice(0, 6000)}\n`
      : '',
    'Return JSON only.',
  ].join('\n');

  return {
    system,
    user,
    task: `artifact.${input.kind}`,
    promptVersion: `artifact.${input.kind}.v1`,
  };
}

export function extractJsonObject(text: string): unknown {
  const trimmed = text.trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start === -1 || end === -1 || end <= start) {
      throw new Error('Model did not return a JSON object');
    }
    return JSON.parse(trimmed.slice(start, end + 1));
  }
}
