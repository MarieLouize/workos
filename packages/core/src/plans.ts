export const PLAN_IDS = ['free', 'pro', 'team'] as const;
export type PlanId = (typeof PLAN_IDS)[number];

export interface PlanLimits {
  members: number;
  activeProfiles: number;
  runsPerMonth: number;
  generationsPerMonth: number;
  tokensPerMonth: number;
}

export const PLAN_LIMITS: Record<PlanId, PlanLimits> = {
  free: {
    members: 3,
    activeProfiles: 2,
    runsPerMonth: 20,
    generationsPerMonth: 30,
    tokensPerMonth: 200_000,
  },
  pro: {
    members: 10,
    activeProfiles: 10,
    runsPerMonth: 200,
    generationsPerMonth: 300,
    tokensPerMonth: 2_000_000,
  },
  team: {
    members: 50,
    activeProfiles: 50,
    runsPerMonth: 1_000,
    generationsPerMonth: 2_000,
    tokensPerMonth: 10_000_000,
  },
};

export function planLimits(plan: string | null | undefined): PlanLimits {
  return PLAN_LIMITS[(plan as PlanId) ?? 'free'] ?? PLAN_LIMITS.free;
}

export function planLabel(plan: string | null | undefined): string {
  return (PLAN_IDS as readonly string[]).includes(plan ?? '') ? (plan as string) : 'free';
}

export function currentPeriodStart(now = new Date()): string {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))
    .toISOString()
    .slice(0, 10);
}

export interface UsageSnapshot {
  periodStart: string;
  scrapes: number;
  generations: number;
  tokens: number;
  storageBytes: number;
}

export function remaining(limit: number, used: number): number {
  return Math.max(0, limit - used);
}
