import type { SourceAdapter } from './types.js';
import { greenhouseAdapter } from './greenhouse.js';
import { leverAdapter } from './lever.js';
import { ashbyAdapter } from './ashby.js';
import { rssAdapter } from './rss.js';
import { hackerNewsAdapter } from './hn.js';
import { remotiveAdapter } from './remotive.js';
import { remoteOkAdapter } from './remoteok.js';
import { arbeitnowAdapter } from './arbeitnow.js';
import { jobicyAdapter } from './jobicy.js';
import { weWorkRemotelyAdapter } from './weworkremotely.js';
import { himalayasAdapter } from './himalayas.js';

const ADAPTERS: Record<string, SourceAdapter> = {
  greenhouse: greenhouseAdapter,
  lever: leverAdapter,
  ashby: ashbyAdapter,
  rss: rssAdapter,
  hackernews: hackerNewsAdapter,
  remotive: remotiveAdapter,
  remoteok: remoteOkAdapter,
  arbeitnow: arbeitnowAdapter,
  jobicy: jobicyAdapter,
  weworkremotely: weWorkRemotelyAdapter,
  himalayas: himalayasAdapter,
};

export function getSourceAdapter(type: string): SourceAdapter | null {
  return ADAPTERS[type] ?? null;
}

export function supportedSourceTypes(): string[] {
  return Object.keys(ADAPTERS);
}

export * from './types.js';
