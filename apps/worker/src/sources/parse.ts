import he from 'he';

const CURRENCY_SYMBOLS: Record<string, string> = {
  $: 'USD',
  '€': 'EUR',
  '£': 'GBP',
  '₦': 'NGN',
};

export interface SalaryRange {
  min: number;
  max: number;
  currency: string;
}

function toAmount(raw: string, thousands: boolean): number {
  const value = Number(raw.replace(/,/g, ''));
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * (thousands ? 1000 : 1));
}

/**
 * Best-effort salary extraction. Returns null when the text has no plausible
 * annual range, so we never invent a number from an hourly or unrelated figure.
 */
export function extractSalary(text: string | null | undefined): SalaryRange | null {
  if (!text) return null;

  const rangeSymbol = text.match(
    /([$€£₦])\s?([\d,.]+)\s?(k)?\s*(?:-|–|—|to)\s*(?:([$€£₦])\s?)?([\d,.]+)\s?(k)?/i,
  );
  if (rangeSymbol) {
    const min = toAmount(rangeSymbol[2] ?? '0', Boolean(rangeSymbol[3]));
    const max = toAmount(rangeSymbol[5] ?? '0', Boolean(rangeSymbol[6]));
    if (min > 0 && max > 0) {
      return {
        min: Math.min(min, max),
        max: Math.max(min, max),
        currency: CURRENCY_SYMBOLS[rangeSymbol[1] ?? '$'] ?? 'USD',
      };
    }
  }

  const rangeWord = text.match(
    /(USD|EUR|GBP|NGN)\s?([\d,.]+)\s?(k)?\s*(?:-|–|—|to)\s*(?:(USD|EUR|GBP|NGN)\s?)?([\d,.]+)\s?(k)?/i,
  );
  if (rangeWord) {
    const min = toAmount(rangeWord[2] ?? '0', Boolean(rangeWord[3]));
    const max = toAmount(rangeWord[5] ?? '0', Boolean(rangeWord[6]));
    if (min > 0 && max > 0) {
      return {
        min: Math.min(min, max),
        max: Math.max(min, max),
        currency: rangeWord[1]?.toUpperCase() ?? 'USD',
      };
    }
  }

  const singleSymbol = text.match(/([$€£₦])\s?([\d,.]+)\s?(k)?/i);
  if (singleSymbol) {
    const amount = toAmount(singleSymbol[2] ?? '0', Boolean(singleSymbol[3]));
    if (amount >= 1000) {
      return {
        min: amount,
        max: amount,
        currency: CURRENCY_SYMBOLS[singleSymbol[1] ?? '$'] ?? 'USD',
      };
    }
  }

  const singleWord = text.match(/(USD|EUR|GBP|NGN)\s?([\d,.]+)\s?(k)?/i);
  if (singleWord) {
    const amount = toAmount(singleWord[2] ?? '0', Boolean(singleWord[3]));
    if (amount >= 1000) {
      return { min: amount, max: amount, currency: singleWord[1]?.toUpperCase() ?? 'USD' };
    }
  }

  return null;
}

export function htmlToText(html: string | null | undefined): string {
  if (!html) return '';
  const decoded = he.decode(html);
  return decoded
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6]|tr|section|article)>/gi, '\n')
    .replace(/<li[^>]*>/gi, '• ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n[ \t]+/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function truncate(value: string, max = 20_000): string {
  return value.length > max ? `${value.slice(0, max)}…` : value;
}

export function firstLine(value: string): string {
  return value
    .split('\n')
    .map((line) => line.trim())
    .find(Boolean) ?? '';
}

const ROLE_PATTERN =
  /\b(engineer|developer|manager|designer|analyst|support|specialist|writer|success|operations|lead|director|scientist|architect|consultant|coordinator|marketer|recruiter|administrator|strategist|head)\b/i;

export interface Headline {
  title: string;
  company: string;
  location: string | null;
}

/**
 * HN "Who is hiring" comments are loosely formatted. Prefer the segment that
 * looks like a role for the title, then the first other segment for company.
 */
export function parseHeadline(line: string): Headline {
  const cleaned = line.replace(/^[\s>*-]+/, '').trim();
  const parts = cleaned
    .split(/\s*[|•]\s*|\s+[–—]\s+|\s+-\s+/)
    .map((part) => part.trim())
    .filter(Boolean);

  if (parts.length === 0) {
    return { title: 'Untitled role', company: 'Hacker News', location: null };
  }

  const locationPart =
    parts.find((part) => /\b(remote|onsite|on-site|hybrid|location)\b/i.test(part)) ?? null;
  const rolePart = parts.find((part) => ROLE_PATTERN.test(part)) ?? parts[0]!;
  const companyPart = parts.find((part) => part !== rolePart && part !== locationPart) ?? 'Hacker News';

  return {
    title: rolePart.slice(0, 180),
    company: companyPart.slice(0, 120),
    location: locationPart,
  };
}
