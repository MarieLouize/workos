import type { RawJob, SourceAdapter, SourceContext } from './types.js';
import { SourceError } from './types.js';
import { fetchJson, sleep, toDateOnly } from './http.js';
import { htmlToText, truncate } from './parse.js';

interface HimalayasJob {
  id?: string | number;
  title?: string;
  companyName?: string;
  companySlug?: string;
  description?: string;
  excerpt?: string;
  locationRestrictions?: string[];
  minSalary?: number | string;
  maxSalary?: number | string;
  salaryCurrency?: string;
  employmentType?: string[] | string;
  pubDate?: string;
  applicationUrl?: string;
  slug?: string;
  categories?: string[];
}

export const himalayasAdapter: SourceAdapter = {
  type: 'himalayas',
  async fetchJobs(context: SourceContext): Promise<RawJob[]> {
    const jobs: RawJob[] = [];
    const seen = new Set<string>();
    const errors: string[] = [];
    const offsets = [0, 20, 40, 60, 80, 100, 120, 140, 160, 180, 200];

    for (const offset of offsets) {
      if (jobs.length >= context.limit) break;
      try {
        const data = await fetchJson<{ jobs?: HimalayasJob[] }>(
          `https://himalayas.app/jobs/api?limit=50&offset=${offset}`,
          { timeoutMs: 12_000 },
        );
        for (const row of data.jobs ?? []) {
          if (!row.title || !row.companyName) continue;
          const url = row.applicationUrl ?? (row.companySlug && row.slug ? `https://himalayas.app/companies/${row.companySlug}/jobs/${row.slug}` : null);
          const externalId = `himalayas-${row.id ?? row.slug ?? url ?? `${row.companyName}:${row.title}`}`;
          if (seen.has(externalId)) continue;
          seen.add(externalId);
          const body = truncate(htmlToText(row.description ?? row.excerpt ?? ''));
          const min = Number(row.minSalary ?? 0);
          const max = Number(row.maxSalary ?? 0);
          jobs.push({
            source: 'himalayas',
            externalId,
            title: row.title.trim(),
            company: row.companyName.trim(),
            url,
            location: Array.isArray(row.locationRestrictions) && row.locationRestrictions.length > 0
              ? row.locationRestrictions.join(', ')
              : 'Worldwide',
            body,
            salaryMin: min || null,
            salaryMax: max || null,
            currency: row.salaryCurrency ?? 'USD',
            datePosted: toDateOnly(row.pubDate),
            tags: [
              ...(row.categories ?? []),
              ...(Array.isArray(row.employmentType) ? row.employmentType : row.employmentType ? [row.employmentType] : []),
            ],
            raw: { id: row.id, offset },
          });
          if (jobs.length >= context.limit) break;
        }
      } catch (error) {
        errors.push(`${offset}: ${error instanceof Error ? error.message : String(error)}`);
      }
      await sleep(100);
    }

    if (jobs.length === 0 && errors.length > 0) throw new SourceError('himalayas', errors.join('; '));
    return jobs;
  },
};
