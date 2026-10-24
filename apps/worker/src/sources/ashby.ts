import type { RawJob, SourceAdapter, SourceContext } from './types.js';
import { SourceError } from './types.js';
import { fetchJson, titleCase, toDateOnly, sleep } from './http.js';
import { htmlToText, extractSalary, truncate } from './parse.js';

interface AshbyJob {
  id?: string;
  title?: string;
  location?: string;
  department?: string;
  employmentType?: string;
  descriptionHtml?: string;
  publishedAt?: string;
  jobUrl?: string;
  applyUrl?: string;
  compensation?: {
    compensationTierSummary?: string;
    scrapeableCompensationSalarySummary?: string;
  };
}

interface AshbyResponse {
  jobs?: AshbyJob[];
}

export function mapAshbyJob(raw: AshbyJob, slug: string): RawJob | null {
  if (!raw.title) return null;
  const body = htmlToText(raw.descriptionHtml);
  const salary = extractSalary(raw.compensation?.compensationTierSummary ?? body);

  return {
    source: 'ashby',
    externalId: `ashby-${slug}-${raw.id ?? raw.jobUrl ?? raw.title}`,
    title: raw.title.trim(),
    company: titleCase(slug),
    url: raw.jobUrl ?? raw.applyUrl ?? null,
    location: raw.location ?? null,
    body: truncate(body),
    salaryMin: salary?.min ?? null,
    salaryMax: salary?.max ?? null,
    currency: salary?.currency ?? null,
    datePosted: toDateOnly(raw.publishedAt),
    tags: [raw.department, raw.employmentType].filter((value): value is string => Boolean(value)),
    raw: { id: raw.id, department: raw.department, compensation: raw.compensation },
  };
}

export const ashbyAdapter: SourceAdapter = {
  type: 'ashby',
  async fetchJobs(context: SourceContext): Promise<RawJob[]> {
    const slugs = context.config.companies
      .map((value) => value.trim().toLowerCase())
      .filter((value) => /^[a-z0-9][a-z0-9-]{0,80}$/.test(value));

    if (slugs.length === 0) {
      throw new SourceError('ashby', 'Add at least one Ashby board slug');
    }

    const jobs: RawJob[] = [];
    const errors: string[] = [];

    for (const slug of slugs) {
      if (jobs.length >= context.limit) break;
      try {
        const response = await fetchJson<AshbyResponse>(
          `https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(slug)}?includeCompensation=true`,
        );
        for (const raw of response.jobs ?? []) {
          const mapped = mapAshbyJob(raw, slug);
          if (mapped) jobs.push(mapped);
          if (jobs.length >= context.limit) break;
        }
      } catch (error) {
        errors.push(`${slug}: ${error instanceof Error ? error.message : String(error)}`);
      }
      await sleep(150);
    }

    if (jobs.length === 0 && errors.length > 0) {
      throw new SourceError('ashby', errors.join('; '));
    }
    return jobs;
  },
};
