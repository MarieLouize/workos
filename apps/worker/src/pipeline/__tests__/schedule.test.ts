import { describe, expect, it } from 'vitest';
import { isDue, nextRunAt } from '../schedule.js';

describe('scheduled runs', () => {
  it('finds the next daily occurrence', () => {
    const next = nextRunAt('0 7 * * *', 'UTC', new Date('2026-10-22T06:00:00Z'));
    expect(next?.toISOString()).toBe('2026-10-22T07:00:00.000Z');
  });

  it('rolls to the next day after the window', () => {
    const next = nextRunAt('0 7 * * *', 'UTC', new Date('2026-10-22T08:00:00Z'));
    expect(next?.toISOString()).toBe('2026-10-23T07:00:00.000Z');
  });

  it('respects the profile timezone', () => {
    const next = nextRunAt('0 7 * * *', 'Africa/Lagos', new Date('2026-10-22T05:00:00Z'));
    expect(next?.toISOString()).toBe('2026-10-22T06:00:00.000Z');
  });

  it('returns null for invalid expressions', () => {
    expect(nextRunAt('not a cron', 'UTC', new Date())).toBeNull();
  });

  it('detects due profiles', () => {
    expect(isDue('0 7 * * *', 'UTC', new Date('2026-10-22T06:00:00Z'), new Date('2026-10-22T07:01:00Z'))).toBe(true);
    expect(isDue('0 7 * * *', 'UTC', new Date('2026-10-22T06:00:00Z'), new Date('2026-10-22T06:59:00Z'))).toBe(false);
  });
});
