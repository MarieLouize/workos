import {
  currentPeriodStart,
  planLimits,
  remaining,
  type PlanLimits,
  type UsageSnapshot,
} from '@workos/core';
import { HttpError } from '../errors.js';
import { serviceClient } from '../supabase.js';

export interface UsageSummary {
  plan: string;
  limits: PlanLimits;
  usage: UsageSnapshot;
  seats: { used: number; limit: number };
  profiles: { used: number; limit: number };
  remaining: { runs: number; generations: number; tokens: number };
}

export async function getOrgPlan(orgId: string): Promise<string> {
  const { data, error } = await serviceClient()
    .from('organizations')
    .select('plan')
    .eq('id', orgId)
    .maybeSingle();
  if (error) throw new HttpError(500, 'org_lookup_failed', error.message);
  if (!data) throw new HttpError(404, 'org_not_found', 'Organization not found');
  return data.plan;
}

export async function getUsage(orgId: string): Promise<UsageSnapshot> {
  const periodStart = currentPeriodStart();
  const { data, error } = await serviceClient()
    .schema('workos').from('usage_counters')
    .select('period_start,scrapes,generations,tokens,storage_bytes')
    .eq('org_id', orgId)
    .eq('period_start', periodStart)
    .maybeSingle();

  if (error) throw new HttpError(500, 'usage_lookup_failed', error.message);

  return {
    periodStart,
    scrapes: data?.scrapes ?? 0,
    generations: data?.generations ?? 0,
    tokens: data?.tokens ?? 0,
    storageBytes: data?.storage_bytes ?? 0,
  };
}

export async function getSeatUsage(orgId: string): Promise<{ used: number; limit: number }> {
  const [members, invitations, plan] = await Promise.all([
    serviceClient()
      .from('org_members')
      .select('*', { count: 'exact', head: true })
      .eq('org_id', orgId)
      .eq('status', 'active'),
    serviceClient()
      .from('invitations')
      .select('*', { count: 'exact', head: true })
      .eq('org_id', orgId)
      .eq('status', 'pending'),
    getOrgPlan(orgId),
  ]);

  if (members.error) throw new HttpError(500, 'member_count_failed', members.error.message);
  if (invitations.error) throw new HttpError(500, 'invite_count_failed', invitations.error.message);

  return {
    used: (members.count ?? 0) + (invitations.count ?? 0),
    limit: planLimits(plan).members,
  };
}

export async function enforceSeatLimit(orgId: string): Promise<void> {
  const seats = await getSeatUsage(orgId);
  if (seats.used >= seats.limit) {
    throw new HttpError(
      409,
      'seat_limit',
      `This plan allows ${seats.limit} seats. Remove a member or upgrade to invite more.`,
    );
  }
}

export async function enforceUsage(
  orgId: string,
  metric: 'runs' | 'generations',
  amount = 1,
): Promise<void> {
  const [plan, usage] = await Promise.all([getOrgPlan(orgId), getUsage(orgId)]);
  const limits = planLimits(plan);
  const used = metric === 'runs' ? usage.scrapes : usage.generations;
  const limit = metric === 'runs' ? limits.runsPerMonth : limits.generationsPerMonth;

  if (used + amount > limit) {
    throw new HttpError(
      409,
      'usage_limit',
      `The ${plan} plan allows ${limit} ${metric} per month. Used ${used}. Upgrade or wait for the next period.`,
    );
  }
}

export async function enforceTokenBudget(orgId: string): Promise<void> {
  const [plan, usage] = await Promise.all([getOrgPlan(orgId), getUsage(orgId)]);
  const limits = planLimits(plan);
  if (usage.tokens >= limits.tokensPerMonth) {
    throw new HttpError(
      409,
      'usage_limit',
      `The ${plan} plan allows ${limits.tokensPerMonth.toLocaleString()} LLM tokens per month. Used ${usage.tokens.toLocaleString()}.`,
    );
  }
}

export async function incrementUsage(
  orgId: string,
  patch: { scrapes?: number; generations?: number; tokens?: number },
): Promise<void> {
  const { error } = await serviceClient().rpc('increment_usage', {
    p_org: orgId,
    p_scrapes: patch.scrapes ?? 0,
    p_generations: patch.generations ?? 0,
    p_tokens: patch.tokens ?? 0,
  });
  if (error) console.error(`[usage] increment failed for ${orgId}: ${error.message}`);
}

export async function usageSummary(orgId: string): Promise<UsageSummary> {
  const [plan, usage, seats] = await Promise.all([getOrgPlan(orgId), getUsage(orgId), getSeatUsage(orgId)]);
  const limits = planLimits(plan);
  const { count: activeProfiles } = await serviceClient()
    .schema('workos').from('search_profiles')
    .select('*', { count: 'exact', head: true })
    .eq('org_id', orgId)
    .eq('active', true);
  return {
    plan,
    limits,
    usage,
    seats,
    profiles: { used: activeProfiles ?? 0, limit: limits.activeProfiles },
    remaining: {
      runs: remaining(limits.runsPerMonth, usage.scrapes),
      generations: remaining(limits.generationsPerMonth, usage.generations),
      tokens: remaining(limits.tokensPerMonth, usage.tokens),
    },
  };
}
