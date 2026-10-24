import type { RawJob, SourceAdapter, SourceContext } from './types.js';
import { SourceError } from './types.js';
import { fetchJson, titleCase, toDateOnly, sleep } from './http.js';
import { htmlToText, extractSalary, truncate } from './parse.js';

interface GreenhouseJob {
  id?: number | string;
  title?: string;
  company_name?: string;
  absolute_url?: string;
  updated_at?: string;
  location?: { name?: string };
  content?: string;
  metadata?: Array<{ name?: string; value?: string | null }>;
}

interface GreenhouseResponse {
  jobs?: GreenhouseJob[];
}

export function mapGreenhouseJob(raw: GreenhouseJob, slug: string): RawJob | null {
  if (!raw.title) return null;
  const body = htmlToText(raw.content);
  const salary = extractSalary(body);

  return {
    source: 'greenhouse',
    externalId: `gh-${slug}-${raw.id ?? raw.absolute_url ?? raw.title}`,
    title: raw.title.trim(),
    company: (raw.company_name || titleCase(slug)).trim(),
    url: raw.absolute_url ?? null,
    location: raw.location?.name ?? null,
    body: truncate(body),
    salaryMin: salary?.min ?? null,
    salaryMax: salary?.max ?? null,
    currency: salary?.currency ?? null,
    datePosted: toDateOnly(raw.updated_at),
    tags: (raw.metadata ?? [])
      .map((item) => item.value)
      .filter((value): value is string => Boolean(value)),
    raw: { id: raw.id, title: raw.title, location: raw.location?.name, metadata: raw.metadata },
  };
}

export const greenhouseAdapter: SourceAdapter = {
  type: 'greenhouse',
  async fetchJobs(context: SourceContext): Promise<RawJob[]> {
    const slugs = context.config.companies
      .map((value) => value.trim().toLowerCase())
      .filter((value) => /^[a-z0-9][a-z0-9-]{0,80}$/.test(value));

    if (slugs.length === 0) {
      throw new SourceError('greenhouse', 'Add at least one Greenhouse board slug');
    }

    const jobs: RawJob[] = [];
    const errors: string[] = [];

    for (const slug of slugs) {
      if (jobs.length >= context.limit) break;
      try {
        const response = await fetchJson<GreenhouseResponse>(
          `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(slug)}/jobs?content=true`,
        );
        for (const raw of response.jobs ?? []) {
          const mapped = mapGreenhouseJob(raw, slug);
          if (mapped) jobs.push(mapped);
          if (jobs.length >= context.limit) break;
        }
      } catch (error) {
        errors.push(`${slug}: ${error instanceof Error ? error.message : String(error)}`);
      }
      await sleep(150);
    }

    if (jobs.length === 0 && errors.length > 0) {
      throw new SourceError('greenhouse', errors.join('; '));
    }
    return jobs;
  },
};
