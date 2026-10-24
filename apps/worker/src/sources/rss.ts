import { XMLParser } from 'fast-xml-parser';
import type { RawJob, SourceAdapter, SourceContext } from './types.js';
import { SourceError } from './types.js';
import { fetchText, stableHash, toDateOnly } from './http.js';
import { htmlToText, extractSalary, truncate } from './parse.js';

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  textNodeName: '#text',
  trimValues: true,
  parseTagValue: false,
});

function asArray<T>(value: T | T[] | undefined | null): T[] {
  if (value == null) return [];
  return Array.isArray(value) ? value : [value];
}

function textOf(value: unknown): string | null {
  if (value == null) return null;
  if (typeof value === 'string') return value.trim() || null;
  if (typeof value === 'number') return String(value);
  if (typeof value === 'object') {
    const record = value as Record<string, unknown>;
    if (typeof record['#text'] === 'string') return record['#text'].trim() || null;
    if (typeof record['@_href'] === 'string') return record['@_href'].trim() || null;
  }
  return null;
}

function extractLink(value: unknown): string | null {
  for (const entry of asArray(value)) {
    const direct = textOf(entry);
    if (direct) return direct;
    if (entry && typeof entry === 'object') {
      const record = entry as Record<string, unknown>;
      if (typeof record['@_href'] === 'string') return record['@_href'];
    }
  }
  return null;
}

function detectLocation(text: string): string | null {
  const match = text.match(/\b(?:location|based)\s*[:\-]\s*([^\n|]{2,80})/i);
  if (match?.[1]) return match[1].trim();
  if (/\bremote\b/i.test(text)) return 'Remote';
  return null;
}

export function parseRssFeed(
  xml: string,
  feedUrl: string,
  source: string,
): RawJob[] {
  let document: Record<string, unknown>;
  try {
    document = parser.parse(xml) as Record<string, unknown>;
  } catch {
    throw new Error('Feed is not valid XML');
  }

  const rss = document.rss as Record<string, unknown> | undefined;
  const channel = rss?.channel as Record<string, unknown> | undefined;
  const atom = document.feed as Record<string, unknown> | undefined;

  const feedTitle =
    textOf(channel?.title) ??
    textOf(atom?.title) ??
    (() => {
      try {
        return new URL(feedUrl).hostname;
      } catch {
        return 'RSS feed';
      }
    })();

  const items = channel ? asArray(channel.item) : atom ? asArray(atom.entry) : [];
  const jobs: RawJob[] = [];

  for (const rawItem of items) {
    if (!rawItem || typeof rawItem !== 'object') continue;
    const item = rawItem as Record<string, unknown>;
    const title = textOf(item.title);
    if (!title) continue;

    const link = extractLink(item.link) ?? textOf(item.guid) ?? feedUrl;
    const content =
      textOf(item['content:encoded']) ??
      textOf(item.description) ??
      textOf(item.summary) ??
      textOf(item.content) ??
      '';
    const body = truncate(htmlToText(content));
    const author =
      textOf(item['dc:creator']) ??
      textOf(item.author) ??
      textOf((item.author as Record<string, unknown> | undefined)?.name);
    const salary = extractSalary(body);
    const dateValue = item.pubDate ?? item.published ?? item.updated ?? item['dc:date'];

    jobs.push({
      source,
      externalId: `rss-${stableHash(`${link}|${title}`)}`,
      title: title.slice(0, 200),
      company: (author ?? feedTitle ?? 'RSS feed').slice(0, 120),
      url: link,
      location: detectLocation(body),
      body,
      salaryMin: salary?.min ?? null,
      salaryMax: salary?.max ?? null,
      currency: salary?.currency ?? null,
      datePosted: toDateOnly(dateValue),
      tags: asArray(item.category)
        .map((category) => textOf(category))
        .filter((value): value is string => Boolean(value)),
      raw: { feedUrl, guid: textOf(item.guid) },
    });
  }

  return jobs;
}

function feedUrls(context: SourceContext): string[] {
  const configured = context.config.config?.feeds;
  const extra = Array.isArray(configured)
    ? configured.filter((value): value is string => typeof value === 'string')
    : [];
  return [...new Set([...context.config.companies, ...extra].map((value) => value.trim()).filter(Boolean))];
}

export const rssAdapter: SourceAdapter = {
  type: 'rss',
  async fetchJobs(context: SourceContext): Promise<RawJob[]> {
    const feeds = feedUrls(context);
    if (feeds.length === 0) {
      throw new SourceError('rss', 'Add at least one feed URL');
    }

    const jobs: RawJob[] = [];
    const errors: string[] = [];

    for (const feed of feeds) {
      if (jobs.length >= context.limit) break;
      try {
        const { text, url } = await fetchText(feed, { maxBytes: 1_000_000 });
        const parsed = parseRssFeed(text, url, 'rss');
        for (const job of parsed) {
          jobs.push(job);
          if (jobs.length >= context.limit) break;
        }
      } catch (error) {
        errors.push(`${feed}: ${error instanceof Error ? error.message : String(error)}`);
      }
    }

    if (jobs.length === 0 && errors.length > 0) {
      throw new SourceError('rss', errors.join('; '));
    }
    return jobs;
  },
};
