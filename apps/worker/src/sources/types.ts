import type { SourceConfig } from '@workos/core';

export interface SourceContext {
  orgId: string;
  config: SourceConfig;
  limit: number;
  now?: Date;
}

export interface RawJob {
  source: string;
  externalId: string;
  title: string;
  company: string;
  url?: string | null;
  location?: string | null;
  body?: string | null;
  salaryMin?: number | null;
  salaryMax?: number | null;
  currency?: string | null;
  datePosted?: string | null;
  tags?: string[];
  raw?: unknown;
}

export interface SourceAdapter {
  type: string;
  fetchJobs(context: SourceContext): Promise<RawJob[]>;
}

export class SourceError extends Error {
  constructor(
    readonly source: string,
    message: string,
    readonly cause?: unknown,
  ) {
    super(message);
    this.name = 'SourceError';
  }
}
