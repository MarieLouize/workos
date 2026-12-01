import type { RawJob, SourceAdapter, SourceContext } from './types.js';
import { SourceError } from './types.js';
import { fetchJson, toDateOnly } from './http.js';
import { extractSalary, htmlToText, truncate } from './parse.js';

interface ArbeitnowJob {
  slug?: string;
  company_name?: string;
  title?: string;
  description?: string;
  remote?: boolean;
  url?: string;
  tags?: string[];
  job_types?: string[];
  location?: string;
  created_at?: number;
}

export const arbeitnowAdapter: SourceAdapter = {
  type: 'arbeitnow',
  async fetchJobs(context: SourceContext): Promise<RawJob[]> {
    try {
      const data = await fetchJson<{ data?: ArbeitnowJob[] }>(
        'https://www.arbeitnow.com/api/job-board-api?page=1',
        { timeoutMs: 12_000, maxBytes: 10_000_000 },
      );
      const rows = (data.data ?? []).filter((job) => job.remote === true);
      const jobs: RawJob[] = [];
      for (const row of rows) {
        if (!row.title || !row.company_name || !row.url) continue;
        const body = truncate(htmlToText(row.description ?? ''));
        const salary = extractSalary(body);
        jobs.push({
          source: 'arbeitnow',
          externalId: `arbeitnow-${row.slug ?? row.url}`,
          title: row.title.trim(),
          company: row.company_name.trim(),
          url: row.url,
          location: row.location ? `${row.location} (Remote)` : 'Europe (Remote)',
          body,
          salaryMin: salary?.min ?? null,
          salaryMax: salary?.max ?? null,
          currency: salary?.currency ?? null,
          datePosted: toDateOnly(row.created_at ? row.created_at * 1000 : null),
          tags: [...(row.tags ?? []), ...(row.job_types ?? [])],
          raw: { slug: row.slug },
        });
        if (jobs.length >= context.limit) break;
      }
      return jobs;
    } catch (error) {
      throw new SourceError('arbeitnow', error instanceof Error ? error.message : String(error));
    }
  },
};
