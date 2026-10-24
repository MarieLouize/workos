const LEGAL_SUFFIXES = /\b(inc|inc\.|incorporated|llc|ltd|ltd\.|limited|corp|corp\.|corporation|gmbh|plc|co|co\.)\b/gi;

export function normalizeCompany(value: string): string {
  return (value || '')
    .toLowerCase()
    .replace(LEGAL_SUFFIXES, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeTitle(value: string): string {
  return (value || '')
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\b(senior|sr|junior|jr|lead|principal|staff)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeLocation(value: string): string {
  return (value || '')
    .toLowerCase()
    .replace(/\b(remote|hybrid|onsite|on-site)\b/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

async function sha256(value: string): Promise<string> {
  const data = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Stable identity for a posting. Same company/title/location normalizes to the
 * same hash so re-scrapes update instead of duplicating.
 */
export async function dedupeHash(input: {
  company: string;
  title: string;
  location?: string;
}): Promise<string> {
  const canonical = [
    normalizeCompany(input.company),
    normalizeTitle(input.title),
    normalizeLocation(input.location ?? ''),
  ].join('|');
  return sha256(canonical);
}
