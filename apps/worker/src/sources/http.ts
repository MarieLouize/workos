import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

const USER_AGENT = 'WorkOS/0.1 (+https://github.com; job aggregation; contact: operator)';
const MAX_BYTES = 2_000_000;

export interface FetchTextOptions {
  timeoutMs?: number;
  maxBytes?: number;
  allowPrivate?: boolean;
  headers?: Record<string, string>;
}

export interface FetchTextResult {
  text: string;
  url: string;
  contentType: string | null;
}

export async function fetchText(url: string, options: FetchTextOptions = {}): Promise<FetchTextResult> {
  const { timeoutMs = 15_000, maxBytes = MAX_BYTES, allowPrivate = false, headers = {} } = options;
  const parsed = parseHttpUrl(url);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    let current = parsed;
    let response: Response | null = null;

    for (let redirects = 0; redirects <= 3; redirects += 1) {
      if (!allowPrivate) await assertPublicHost(current.hostname);

      response = await fetch(current.toString(), {
        signal: controller.signal,
        redirect: 'manual',
        headers: {
          'user-agent': USER_AGENT,
          accept: 'application/json, application/xml, text/xml, text/html;q=0.9, */*;q=0.8',
          ...headers,
        },
      });

      const isRedirect = [301, 302, 303, 307, 308].includes(response.status);
      if (!isRedirect) break;

      await response.body?.cancel();
      const location = response.headers.get('location');
      if (!location) throw new Error(`Redirect ${response.status} without a location`);
      current = new URL(location, current);
      response = null;
    }

    if (!response) throw new Error('Too many redirects');

    if (!response.ok) {
      throw new Error(`HTTP ${response.status} ${response.statusText}`);
    }

    const contentLength = Number(response.headers.get('content-length') ?? 0);
    if (contentLength > maxBytes) throw new Error(`Response too large (${contentLength} bytes)`);

    const text = await response.text();
    if (Buffer.byteLength(text) > maxBytes) throw new Error('Response too large');

    return {
      text,
      url: response.url,
      contentType: response.headers.get('content-type'),
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchJson<T>(url: string, options: FetchTextOptions = {}): Promise<T> {
  const { text } = await fetchText(url, options);
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error(`Expected JSON from ${url}`);
  }
}

export function parseHttpUrl(value: string): URL {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error('Invalid URL');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error('Only http and https URLs are allowed');
  }
  return url;
}

export async function assertPublicHost(hostname: string): Promise<void> {
  if (!hostname) throw new Error('Missing hostname');
  if (hostname.toLowerCase() === 'localhost') throw new Error('Localhost is not allowed');

  const directIpVersion = isIP(hostname);
  if (directIpVersion !== 0) {
    if (isPrivateIp(hostname)) throw new Error('Private IP addresses are not allowed');
    return;
  }

  const addresses = await lookup(hostname, { all: true, verbatim: true });
  if (addresses.length === 0) throw new Error('Host did not resolve');
  for (const address of addresses) {
    if (isPrivateIp(address.address)) throw new Error('Host resolves to a private address');
  }
}

export function isPrivateIp(value: string): boolean {
  if (isIP(value) === 4) {
    const parts = value.split('.').map(Number);
    const [a, b] = parts;
    if (a === undefined || b === undefined) return true;
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 198 && (b === 18 || b === 19)) ||
      a >= 224
    );
  }

  if (isIP(value) === 6) {
    const normalized = value.toLowerCase();
    if (normalized === '::1' || normalized === '::') return true;
    if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true;
    if (normalized.startsWith('fe8') || normalized.startsWith('fe9') || normalized.startsWith('fea') || normalized.startsWith('feb')) {
      return true;
    }
    if (normalized.startsWith('::ffff:')) {
      return isPrivateIp(normalized.slice('::ffff:'.length));
    }
    return false;
  }

  return true;
}

export async function mapLimit<T, R>(
  items: T[],
  limit: number,
  mapper: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let cursor = 0;
  const workerCount = Math.max(1, Math.min(limit, items.length));

  await Promise.all(
    Array.from({ length: workerCount }, async () => {
      while (cursor < items.length) {
        const index = cursor;
        cursor += 1;
        const item = items[index];
        if (item === undefined) continue;
        results[index] = await mapper(item, index);
      }
    }),
  );

  return results;
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function toDateOnly(value: unknown): string | null {
  if (!value) return null;
  const date = new Date(typeof value === 'number' ? value : String(value));
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString().slice(0, 10);
}

export function titleCase(value: string): string {
  return value
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function stableHash(value: string): string {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}
