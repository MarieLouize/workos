import type { ArtifactContent, ArtifactKind } from '@workos/core';
import type { ArtifactFact, ArtifactJobInput } from './prompts.js';

function tokens(value: string): string[] {
  return value.toLowerCase().split(/[^a-z0-9]+/).filter((token) => token.length > 3);
}

function relevance(fact: ArtifactFact, job: ArtifactJobInput): number {
  const jobText = `${job.title} ${job.body ?? ''}`.toLowerCase();
  const factText = `${fact.key} ${fact.value}`.toLowerCase();
  const overlap = [...new Set(tokens(factText))].filter((token) => jobText.includes(token)).length;
  return overlap + (fact.verified ? 2 : 0);
}

/**
 * Deterministic, fully cited fallback. Used when no provider/key is configured
 * or when the model output fails validation. It never invents content.
 */
export function deterministicArtifactContent(input: {
  kind: ArtifactKind;
  job: ArtifactJobInput;
  facts: ArtifactFact[];
  question?: string;
}): ArtifactContent {
  const sorted = [...input.facts]
    .filter((fact) => fact.kind !== 'voice')
    .sort((a, b) => relevance(b, input.job) - relevance(a, input.job))
    .slice(0, 12);

  const groups = new Map<string, ArtifactFact[]>();
  for (const fact of sorted) {
    const key =
      fact.kind === 'skill'
        ? 'Skills'
        : fact.kind === 'project'
          ? 'Projects'
          : fact.kind === 'education'
            ? 'Education'
            : fact.kind === 'preference'
              ? 'Profile'
              : 'Experience';
    groups.set(key, [...(groups.get(key) ?? []), fact]);
  }

  const sections = [...groups.entries()]
    .map(([title, facts]) => ({
      title,
      blocks: facts.map((fact) => ({ text: fact.value.slice(0, 600), factIds: [fact.id] })),
    }))
    .filter((section) => section.blocks.length > 0);

  if (sections.length === 0) {
    sections.push({
      title: 'Draft',
      blocks: [
        {
          text: `No context facts are available yet. Add verified facts before generating a ${input.kind.replace('_', ' ')}.`,
          factIds: [],
        },
      ],
    });
  }

  const title =
    input.kind === 'cover_letter'
      ? `Cover letter — ${input.job.title}`
      : input.kind === 'form_answer'
        ? `Answer — ${input.question ?? input.job.title}`
        : input.kind === 'outreach'
          ? `Outreach — ${input.job.company}`
          : `Resume — ${input.job.title}`;

  return {
    title,
    summary:
      input.kind === 'cover_letter'
        ? 'Dear Hiring Manager,'
        : `Grounded draft for ${input.job.title} at ${input.job.company}. Review and verify every line before use.`,
    sections,
  };
}
