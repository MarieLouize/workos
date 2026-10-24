import type { RawJob, SourceAdapter, SourceContext } from './types.js';
import { SourceError } from './types.js';
import { fetchJson, mapLimit, toDateOnly } from './http.js';
import { extractSalary, firstLine, htmlToText, parseHeadline, truncate } from './parse.js';

interface AlgoliaHit {
  objectID?: string;
  title?: string;
  created_at_i?: number;
}

interface AlgoliaResponse {
  hits?: AlgoliaHit[];
}

interface HnItem {
  id?: number;
  text?: string;
  time?: number;
  deleted?: boolean;
  dead?: boolean;
  kids?: number[];
}

function detectLocation(text: string): string | null {
  const match = text.match(/\b(?:location|based)\s*[:\-]\s*([^\n|]{2,80})/i);
  if (match?.[1]) return match[1].trim();
  if (/\bremote\b/i.test(text)) return 'Remote';
  return null;
}

export function mapHnComment(raw: HnItem, threadId: string | null): RawJob | null {
  if (!raw.id || !raw.text || raw.deleted || raw.dead) return null;
  const body = truncate(htmlToText(raw.text));
  if (body.length < 20) return null;

  const headline = parseHeadline(firstLine(body));
  const salary = extractSalary(body);
  const location = headline.location ?? detectLocation(body);

  return {
    source: 'hackernews',
    externalId: `hn-${raw.id}`,
    title: headline.title,
    company: headline.company,
    url: `https://news.ycombinator.com/item?id=${raw.id}`,
    location,
    body,
    salaryMin: salary?.min ?? null,
    salaryMax: salary?.max ?? null,
    currency: salary?.currency ?? null,
    datePosted: raw.time ? toDateOnly(raw.time * 1000) : null,
    tags: ['hn', ...(threadId ? [`thread-${threadId}`] : [])],
    raw: { id: raw.id, threadId, time: raw.time },
  };
}

async function findLatestThread(): Promise<string | null> {
  const response = await fetchJson<AlgoliaResponse>(
    'https://hn.algolia.com/api/v1/search_by_date?query=Ask%20HN%3A%20Who%20is%20hiring&tags=story&hitsPerPage=20',
  );
  const candidates = (response.hits ?? [])
    .filter((hit) => hit.objectID && /who is hiring/i.test(hit.title ?? ''))
    .sort((a, b) => (b.created_at_i ?? 0) - (a.created_at_i ?? 0));
  return candidates[0]?.objectID ?? null;
}

export const hackerNewsAdapter: SourceAdapter = {
  type: 'hackernews',
  async fetchJobs(context: SourceContext): Promise<RawJob[]> {
    const configuredThread = context.config.config?.threadId;
    const threadId =
      typeof configuredThread === 'string' || typeof configuredThread === 'number'
        ? String(configuredThread)
        : await findLatestThread();

    if (!threadId) {
      throw new SourceError('hackernews', 'Could not find a recent "Who is hiring" thread');
    }

    const thread = await fetchJson<HnItem>(
      `https://hacker-news.firebaseio.com/v0/item/${encodeURIComponent(threadId)}.json`,
    );
    if (!thread?.kids || thread.kids.length === 0) {
      throw new SourceError('hackernews', 'Thread has no comments');
    }

    const commentIds = thread.kids.slice(0, Math.min(context.limit * 2, 120));
    const comments = await mapLimit(commentIds, 5, async (id) => {
      try {
        return await fetchJson<HnItem>(
          `https://hacker-news.firebaseio.com/v0/item/${id}.json`,
        );
      } catch {
        return null;
      }
    });

    const jobs: RawJob[] = [];
    for (const comment of comments) {
      if (!comment) continue;
      const mapped = mapHnComment(comment, threadId);
      if (mapped) jobs.push(mapped);
      if (jobs.length >= context.limit) break;
    }

    if (jobs.length === 0) {
      throw new SourceError('hackernews', 'No usable job comments found in the thread');
    }
    return jobs;
  },
};
