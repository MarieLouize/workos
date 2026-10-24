import type { RawJob, SourceAdapter, SourceContext } from './types.js';
import { SourceError } from './types.js';
import { fetchJson, titleCase, toDateOnly, sleep } from './http.js';
import { htmlToText, truncate } from './parse.js';

interface LeverPosting {
  id?: string;
  text?: string;
  hostedUrl?: string;
  createdAt?: number;
  descriptionPlain?: string;
  description?: string;
  categories?: { location?: string; team?: string; commitment?: string };
  salaryRange?: { min?: number; max?: number; currency?: string; interval?: string };
}

export function mapLeverPosting(raw: LeverPosting, slug: string): RawJob | null {
  if (!raw.text) return null;
  const body = raw.descriptionPlain ?? htmlToText(raw.description);
  const salary = raw.salaryRange;

  return {
    source: 'lever',
    externalId: `lever-${slug}-${raw.id ?? raw.hostedUrl ?? raw.text}`,
    title: raw.text.trim(),
    company: titleCase(slug),
    url: raw.hostedUrl ?? null,
    location: raw.categories?.location ?? null,
    body: truncate(body),
    salaryMin: salary?.min ?? null,
    salaryMax: salary?.max ?? null,
    currency: salary?.currency ?? null,
    datePosted: toDateOnly(raw.createdAt),
    tags: [raw.categories?.team, raw.categories?.commitment].filter(
      (value): value is string => Boolean(value),
    ),
    raw: { id: raw.id, categories: raw.categories, salaryRange: salary },
  };
}

export const leverAdapter: SourceAdapter = {
  type: 'lever',
  async fetchJobs(context: SourceContext): Promise<RawJob[]> {
    const slugs = context.config.companies
      .map((value) => value.trim().toLowerCase())
      .filter((value) => /^[a-z0-9][a-z0-9-]{0,80}$/.test(value));

    if (slugs.length === 0) {
      throw new SourceError('lever', 'Add at least one Lever board slug');
    }

    const jobs: RawJob[] = [];
    const errors: string[] = [];

    for (const slug of slugs) {
      if (jobs.length >= context.limit) break;
      try {
        const response = await fetchJson<LeverPosting[]>(
          `https://api.lever.co/v0/postings/${encodeURIComponent(slug)}?mode=json`,
        );
        for (const raw of response) {
          const mapped = mapLeverPosting(raw, slug);
          if (mapped) jobs.push(mapped);
          if (jobs.length >= context.limit) break;
        }
      } catch (error) {
        errors.push(`${slug}: ${error instanceof Error ? error.message : String(error)}`);
      }
      await sleep(150);
    }

    if (jobs.length === 0 && errors.length > 0) {
      throw new SourceError('lever', errors.join('; '));
    }
    return jobs;
  },
};
