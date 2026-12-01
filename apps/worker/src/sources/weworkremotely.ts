import type { RawJob, SourceAdapter, SourceContext } from './types.js';
import { SourceError } from './types.js';
import { fetchText, sleep, stableHash, toDateOnly } from './http.js';
import { extractSalary, htmlToText, truncate } from './parse.js';

const FEEDS = [
  { url: 'https://weworkremotely.com/categories/remote-customer-support-jobs.rss', category: 'Support' },
  { url: 'https://weworkremotely.com/categories/remote-sales-and-marketing-jobs.rss', category: 'Success/Growth' },
  { url: 'https://weworkremotely.com/categories/all-other-remote-jobs.rss', category: 'Operations' },
  { url: 'https://weworkremotely.com/categories/remote-product-jobs.rss', category: 'Product' },
  { url: 'https://weworkremotely.com/categories/remote-devops-sysadmin-jobs.rss', category: 'DevOps/SysAdmin' },
  { url: 'https://weworkremotely.com/categories/remote-front-end-programming-jobs.rss', category: 'Frontend' },
  { url: 'https://weworkremotely.com/categories/remote-full-stack-programming-jobs.rss', category: 'Full-stack' },
  { url: 'https://weworkremotely.com/categories/remote-back-end-programming-jobs.rss', category: 'Backend' },
  { url: 'https://weworkremotely.com/categories/remote-design-jobs.rss', category: 'Design/Content' },
  { url: 'https://weworkremotely.com/categories/remote-management-and-finance-jobs.rss', category: 'Management' },
];

function unwrap(value: string): string {
  return value.replace(/^<!\[CDATA\[/, '').replace(/\]\]>$/, '').trim();
}

function tag(itemXml: string, name: string): string | null {
  const match = itemXml.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)<\\/${name}>`, 'i'));
  return match?.[1] ? unwrap(match[1]) : null;
}

export const weWorkRemotelyAdapter: SourceAdapter = {
  type: 'weworkremotely',
  async fetchJobs(context: SourceContext): Promise<RawJob[]> {
    const jobs: RawJob[] = [];
    const seen = new Set<string>();
    const errors: string[] = [];

    for (const feed of FEEDS) {
      if (jobs.length >= context.limit) break;
      try {
        const { text } = await fetchText(feed.url, { maxBytes: 1_500_000, timeoutMs: 12_000 });
        const blocks = text.match(/<item>[\s\S]*?<\/item>/gi) ?? [];
        for (const block of blocks) {
          const rawTitle = tag(block, 'title');
          const link = tag(block, 'link');
          if (!rawTitle || !link || seen.has(link)) continue;
          seen.add(link);

          let company = 'WeWorkRemotely Employer';
          let title = htmlToText(rawTitle);
          const separator = title.indexOf(':');
          if (separator > 0) {
            company = title.slice(0, separator).trim();
            title = title.slice(separator + 1).trim();
          }

          const description = tag(block, 'description') ?? '';
          const body = truncate(htmlToText(description));
          const salary = extractSalary(body);
          const region = tag(block, 'region');
          const location = region ? htmlToText(region) : 'Worldwide';

          jobs.push({
            source: 'weworkremotely',
            externalId: `wwr-${stableHash(link)}`,
            title: title.slice(0, 200),
            company: company.slice(0, 120),
            url: link,
            location,
            body,
            salaryMin: salary?.min ?? null,
            salaryMax: salary?.max ?? null,
            currency: salary?.currency ?? null,
            datePosted: toDateOnly(tag(block, 'pubDate')),
            tags: [feed.category, 'WeWorkRemotely'],
            raw: { feed: feed.url, category: feed.category },
          });
          if (jobs.length >= context.limit) break;
        }
      } catch (error) {
        errors.push(`${feed.category}: ${error instanceof Error ? error.message : String(error)}`);
      }
      await sleep(100);
    }

    if (jobs.length === 0 && errors.length > 0) throw new SourceError('weworkremotely', errors.join('; '));
    return jobs;
  },
};
