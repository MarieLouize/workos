import { parseExpression } from 'cron-parser';

/** Next cron occurrence after `from`, or null for an invalid expression/timezone. */
export function nextRunAt(cron: string, timezone: string, from: Date): Date | null {
  try {
    const interval = parseExpression(cron, { currentDate: from, tz: timezone });
    return interval.next().toDate();
  } catch {
    return null;
  }
}

export function isDue(cron: string, timezone: string, from: Date, now = new Date()): boolean {
  const next = nextRunAt(cron, timezone, from);
  return next !== null && next.getTime() <= now.getTime();
}
