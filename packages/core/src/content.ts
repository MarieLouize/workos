import { z } from 'zod';

export const CONTENT_METRICS = [
  'impressions',
  'likes',
  'comments',
  'saves',
  'clicks',
  'replies',
] as const;

export type ContentMetric = (typeof CONTENT_METRICS)[number];

export const contentDraftSchema = z.object({
  angle: z.string().trim().min(3).max(200),
  body: z.string().trim().min(20).max(8000),
  expectedOutcome: z.object({
    metric: z.enum(CONTENT_METRICS),
    target: z.number().int().positive().max(1_000_000_000),
  }),
  factIds: z.array(z.string().uuid()).min(1).max(20),
});

export type ContentDraft = z.infer<typeof contentDraftSchema>;

export function contentPreview(body: string, max = 160): string {
  const first = body
    .split(/\n+/)
    .map((line) => line.trim())
    .find(Boolean) ?? '';
  return first.length > max ? `${first.slice(0, max)}…` : first;
}

export function targetMet(
  expected: { metric?: string; target?: number } | null | undefined,
  actual: Record<string, number>,
): boolean {
  if (!expected?.metric || typeof expected.target !== 'number') return false;
  return (actual[expected.metric] ?? 0) >= expected.target;
}
