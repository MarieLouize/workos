import type { RawJob, SourceAdapter, SourceContext } from './types.js';
import { SourceError } from './types.js';
import { fetchJson, toDateOnly } from './http.js';
import { extractSalary, htmlToText, truncate } from './parse.js';

interface RemoteOkJob {
  id?: string | number;
  company?: string;
  position?: string;
  description?: string;
  location?: string;
  url?: string;
  salary_min?: number;
  salary_max?: number;
  date?: string;
  epoch?: number;
  tags?: string[];
}

export const remoteOkAdapter: SourceAdapter = {
  type: 'remoteok',
  async fetchJobs(context: SourceContext): Promise<RawJob[]> {
    try {
      const data = await fetchJson<unknown[]>('https://remoteok.com/api', { timeoutMs: 12_000 });
      const rows = Array.isArray(data) ? data.slice(1) : [];
      const jobs: RawJob[] = [];
      for (const row of rows as RemoteOkJob[]) {
        if (!row.position || !row.company) continue;
        const body = truncate(htmlToText(row.description ?? ''));
        const salary =
          row.salary_min && row.salary_max
            ? {
                min: Number(row.salary_min),
                max: Number(row.salary_max),
                currency: 'USD',
              }
            : extractSalary(body);
        jobs.push({
          source: 'remoteok',
          externalId: `remoteok-${row.id ?? row.url ?? row.position}`,
          title: row.position.trim(),
          company: row.company.trim(),
          url: row.url ?? null,
          location: row.location ?? 'Worldwide',
          body,
          salaryMin: salary?.min ?? null,
          salaryMax: salary?.max ?? null,
          currency: salary?.currency ?? null,
          datePosted: toDateOnly(row.date ?? (row.epoch ? row.epoch * 1000 : null)),
          tags: row.tags ?? [],
          raw: { id: row.id },
        });
        if (jobs.length >= context.limit) break;
      }
      return jobs;
    } catch (error) {
      throw new SourceError('remoteok', error instanceof Error ? error.message : String(error));
    }
  },
};
