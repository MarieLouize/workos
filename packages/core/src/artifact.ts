import { z } from 'zod';

export const ARTIFACT_KINDS = [
  'resume',
  'cover_letter',
  'form_answer',
  'outreach',
] as const;

export type ArtifactKind = (typeof ARTIFACT_KINDS)[number];

export const artifactBlockSchema = z.object({
  text: z.string().trim().min(1).max(4000),
  factIds: z.array(z.string().uuid()).max(20).default([]),
});

export const artifactSectionSchema = z.object({
  title: z.string().trim().min(1).max(120),
  blocks: z.array(artifactBlockSchema).min(1).max(40),
});

export const artifactContactSchema = z.object({
  name: z.string().trim().max(160).optional(),
  email: z.string().trim().max(200).optional(),
  phone: z.string().trim().max(60).optional(),
  location: z.string().trim().max(200).optional(),
  links: z.array(z.string().trim().max(300)).max(6).optional(),
});

export const artifactContentSchema = z.object({
  title: z.string().trim().min(1).max(200),
  summary: z.string().trim().max(3000).optional(),
  question: z.string().trim().max(1000).optional(),
  contact: artifactContactSchema.optional(),
  sections: z.array(artifactSectionSchema).min(1).max(20),
});

export type ArtifactContact = z.infer<typeof artifactContactSchema>;
export type ArtifactBlock = z.infer<typeof artifactBlockSchema>;
export type ArtifactSection = z.infer<typeof artifactSectionSchema>;
export type ArtifactContent = z.infer<typeof artifactContentSchema>;

export interface FlatArtifactBlock {
  sectionIndex: number;
  blockIndex: number;
  sectionTitle: string;
  text: string;
  factIds: string[];
}

export function flattenArtifactBlocks(content: ArtifactContent): FlatArtifactBlock[] {
  return content.sections.flatMap((section, sectionIndex) =>
    section.blocks.map((block, blockIndex) => ({
      sectionIndex,
      blockIndex,
      sectionTitle: section.title,
      text: block.text,
      factIds: block.factIds,
    })),
  );
}

export function renderArtifactMarkdown(content: ArtifactContent): string {
  const lines: string[] = [`# ${content.title}`, ''];
  if (content.contact) {
    const contactLine = [
      content.contact.name,
      content.contact.email,
      content.contact.phone,
      content.contact.location,
      ...(content.contact.links ?? []),
    ].filter(Boolean).join(' · ');
    if (contactLine) lines.push(contactLine, '');
  }
  if (content.summary) {
    lines.push(content.summary, '');
  }
  for (const section of content.sections) {
    lines.push(`## ${section.title}`, '');
    for (const block of section.blocks) {
      lines.push(`- ${block.text}`);
    }
    lines.push('');
  }
  return lines.join('\n').trim() + '\n';
}
