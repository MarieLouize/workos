import type { RawJob, SourceAdapter, SourceContext } from './types.js';
import { SourceError } from './types.js';
import { fetchJson, sleep, toDateOnly } from './http.js';
import { extractSalary, htmlToText, truncate } from './parse.js';

interface JobicyJob {
  id?: string | number;
  jobTitle?: string;
  companyName?: string;
  jobDescription?: string;
  jobExcerpt?: string;
  jobGeo?: string;
  url?: string;
  annualSalaryMin?: number | string;
  annualSalaryMax?: number | string;
  salaryCurrency?: string;
  pubDate?: string;
  jobIndustry?: string[] | string;
  jobType?: string[] | string;
}

const ENDPOINTS = [
  'https://jobicy.com/api/v2/remote-jobs?count=50&industry=supporting',
  'https://jobicy.com/api/v2/remote-jobs?count=50&industry=content-writing',
  'https://jobicy.com/api/v2/remote-jobs?count=50&industry=marketing',
  'https://jobicy.com/api/v2/remote-jobs?count=50&industry=admin-support',
  'https://jobicy.com/api/v2/remote-jobs?count=50&industry=management',
  'https://jobicy.com/api/v2/remote-jobs?count=50&industry=dev',
  'https://jobicy.com/api/v2/remote-jobs?count=50&industry=data-science',
  'https://jobicy.com/api/v2/remote-jobs?count=50&geo=emea',
  'https://jobicy.com/api/v2/remote-jobs?count=50&geo=europe',
  'https://jobicy.com/api/v2/remote-jobs?count=50&geo=uk',
  'https://jobicy.com/api/v2/remote-jobs?count=50&geo=germany',
  'https://jobicy.com/api/v2/remote-jobs?count=50&geo=france',
];

export const jobicyAdapter: SourceAdapter = {
  type: 'jobicy',
  async fetchJobs(context: SourceContext): Promise<RawJob[]> {
    const jobs: RawJob[] = [];
    const seen = new Set<string>();
    const errors: string[] = [];

    for (const endpoint of ENDPOINTS) {
      if (jobs.length >= context.limit) break;
      try {
        const data = await fetchJson<{ jobs?: JobicyJob[] }>(endpoint, { timeoutMs: 12_000 });
        for (const row of data.jobs ?? []) {
          if (!row.jobTitle || !row.companyName || !row.url || seen.has(row.url)) continue;
          seen.add(row.url);
          const body = truncate(htmlToText(row.jobDescription ?? row.jobExcerpt ?? ''));
          const min = Number(row.annualSalaryMin ?? 0);
          const max = Number(row.annualSalaryMax ?? 0);
          const salary = min || max ? { min, max, currency: row.salaryCurrency ?? 'USD' } : extractSalary(body);
          jobs.push({
            source: 'jobicy',
            externalId: `jobicy-${row.id ?? row.url}`,
            title: row.jobTitle.trim(),
            company: row.companyName.trim(),
            url: row.url,
            location: row.jobGeo ?? 'Worldwide',
            body,
            salaryMin: salary?.min || null,
            salaryMax: salary?.max || null,
            currency: salary?.currency ?? null,
            datePosted: toDateOnly(row.pubDate),
            tags: [
              ...(Array.isArray(row.jobIndustry) ? row.jobIndustry : row.jobIndustry ? [row.jobIndustry] : []),
              ...(Array.isArray(row.jobType) ? row.jobType : row.jobType ? [row.jobType] : []),
            ],
            raw: { id: row.id, endpoint },
          });
          if (jobs.length >= context.limit) break;
        }
      } catch (error) {
        errors.push(`${endpoint}: ${error instanceof Error ? error.message : String(error)}`);
      }
      await sleep(100);
    }

    if (jobs.length === 0 && errors.length > 0) throw new SourceError('jobicy', errors.join('; '));
    return jobs;
  },
};
