import type { SourceAdapter } from './types.js';
import { greenhouseAdapter } from './greenhouse.js';
import { leverAdapter } from './lever.js';
import { ashbyAdapter } from './ashby.js';
import { rssAdapter } from './rss.js';
import { hackerNewsAdapter } from './hn.js';

const ADAPTERS: Record<string, SourceAdapter> = {
  greenhouse: greenhouseAdapter,
  lever: leverAdapter,
  ashby: ashbyAdapter,
  rss: rssAdapter,
  hackernews: hackerNewsAdapter,
};

export function getSourceAdapter(type: string): SourceAdapter | null {
  return ADAPTERS[type] ?? null;
}

export function supportedSourceTypes(): string[] {
  return Object.keys(ADAPTERS);
}

export * from './types.js';
