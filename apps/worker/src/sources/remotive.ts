import type { RawJob, SourceAdapter, SourceContext } from './types.js';
import { SourceError } from './types.js';
import { fetchJson, sleep, toDateOnly } from './http.js';
import { extractSalary, htmlToText, truncate } from './parse.js';

interface RemotiveJob {
  id?: number | string;
  title?: string;
  company_name?: string;
  description?: string;
  candidate_required_location?: string;
  salary?: string;
  url?: string;
  publication_date?: string;
  job_type?: string;
  tags?: string[];
}

const CATEGORIES = [
  'customer-support',
  'customer-service',
  'writing',
  'marketing',
  'operations',
  'qa',
  'artificial-intelligence',
  'account-management',
  'communications',
  'all-others',
];

export const remotiveAdapter: SourceAdapter = {
  type: 'remotive',
  async fetchJobs(context: SourceContext): Promise<RawJob[]> {
    const jobs: RawJob[] = [];
    const seen = new Set<string>();
    const errors: string[] = [];

    for (const category of CATEGORIES) {
      if (jobs.length >= context.limit) break;
      try {
        const data = await fetchJson<{ jobs?: RemotiveJob[] }>(
          `https://remotive.com/api/remote-jobs?category=${encodeURIComponent(category)}`,
          { timeoutMs: 12_000 },
        );
        for (const raw of data.jobs ?? []) {
          if (!raw.title || !raw.company_name || !raw.url || seen.has(raw.url)) continue;
          seen.add(raw.url);
          const body = truncate(htmlToText(raw.description ?? ''));
          const salary = extractSalary(`${raw.title} ${raw.salary ?? ''} ${body.slice(0, 400)}`);
          jobs.push({
            source: 'remotive',
            externalId: `remotive-${raw.id ?? raw.url}`,
            title: raw.title.trim(),
            company: raw.company_name.trim(),
            url: raw.url,
            location: raw.candidate_required_location ?? 'Worldwide',
            body,
            salaryMin: salary?.min ?? null,
            salaryMax: salary?.max ?? null,
            currency: salary?.currency ?? null,
            datePosted: toDateOnly(raw.publication_date),
            tags: raw.tags ?? [category],
            raw: { id: raw.id, category, jobType: raw.job_type },
          });
          if (jobs.length >= context.limit) break;
        }
      } catch (error) {
        errors.push(`${category}: ${error instanceof Error ? error.message : String(error)}`);
      }
      await sleep(100);
    }

    if (jobs.length === 0 && errors.length > 0) throw new SourceError('remotive', errors.join('; '));
    return jobs;
  },
};
