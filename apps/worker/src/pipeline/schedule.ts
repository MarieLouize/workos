import cronParser from 'cron-parser';

/** Next cron occurrence after `from`, or null for an invalid expression/timezone. */
export function nextRunAt(cron: string, timezone: string, from: Date): Date | null {
  try {
    const interval = cronParser.parseExpression(cron, { currentDate: from, tz: timezone });
    return interval.next().toDate();
  } catch {
    return null;
  }
}

export function isDue(cron: string, timezone: string, from: Date, now = new Date()): boolean {
  const next = nextRunAt(cron, timezone, from);
  return next !== null && next.getTime() <= now.getTime();
}
