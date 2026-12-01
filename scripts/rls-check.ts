/**
 * Cross-tenant RLS check.
 *
 * Requires a running Supabase instance and server-side credentials:
 *   SUPABASE_URL=... SUPABASE_ANON_KEY=... SUPABASE_SERVICE_ROLE_KEY=... npm run test:rls
 *
 * Creates two verified users, an org and a search profile for each, then proves
 * that neither user can read or mutate the other tenant's data. Cleans up after
 * itself. Run this against local Supabase and in CI once Docker is available.
 */
import 'dotenv/config';
import './websocket.js';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { randomUUID } from 'node:crypto';

const url = process.env.SUPABASE_URL;
const anonKey = process.env.SUPABASE_ANON_KEY;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !anonKey || !serviceKey) {
  console.error('Missing SUPABASE_URL, SUPABASE_ANON_KEY, or SUPABASE_SERVICE_ROLE_KEY');
  process.exit(2);
}

const admin = createClient(url, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

interface Tenant {
  email: string;
  password: string;
  userId: string;
  orgId: string;
  orgSlug: string;
  careerProfileId: string;
  profileId: string;
  client: SupabaseClient;
}

const results: Array<{ name: string; pass: boolean; detail?: string }> = [];

function check(name: string, pass: boolean, detail?: string) {
  results.push({ name, pass, detail });
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
}

async function makeTenant(label: string): Promise<Tenant> {
  const email = `rls-${label}-${randomUUID().slice(0, 8)}@example.test`;
  const password = `test-${randomUUID()}`;

  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (createError || !created.user) throw createError ?? new Error('user not created');

  const client = createClient(url!, anonKey!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { error: signInError } = await client.auth.signInWithPassword({ email, password });
  if (signInError) throw signInError;

  const slug = `rls-${label}-${randomUUID().slice(0, 8)}`;
  const { data: orgId, error: orgError } = await client.rpc('create_organization', {
    p_name: `RLS ${label}`,
    p_slug: slug,
  });
  if (orgError) throw orgError;

  const { data: career, error: careerError } = await client
    .schema('workos').from('career_profiles')
    .insert({
      org_id: orgId as string,
      name: `${label} career`,
      kind: 'personal',
      owner_user_id: created.user.id,
    })
    .select('id')
    .single();
  if (careerError) throw careerError;

  const { data: profile, error: profileError } = await client
    .schema('workos').from('search_profiles')
    .insert({
      org_id: orgId as string,
      career_profile_id: career.id,
      name: `${label} search`,
      config: {
        directions: [
          {
            key: 'test',
            label: 'Test',
            enabled: true,
            titleKeywords: ['test'],
            bodyKeywords: [],
            excludeKeywords: [],
            minScore: 1,
          },
        ],
        seniority: { include: [], exclude: [], customPatterns: [] },
        locations: { remoteOnly: true, regions: ['worldwide'], excludeOnsite: true, timezoneOverlapHours: 4 },
        keywords: { must: [], nice: [], exclude: [] },
        sources: [],
        scoring: { title: 30, skills: 25, seniority: 15, geo: 20, salary: 5, recency: 5 },
        filters: { minSalary: null, currency: 'USD', maxAgeDays: 45 },
        schedule: { cron: '0 7 * * *', timezone: 'UTC', maxResults: 100 },
      },
    })
    .select('id')
    .single();
  if (profileError) throw profileError;

  return {
    email,
    password,
    userId: created.user.id,
    orgId: orgId as string,
    orgSlug: slug,
    careerProfileId: career.id,
    profileId: profile.id,
    client,
  };
}

async function main() {
  const a = await makeTenant('a');
  const b = await makeTenant('b');

  const aOrgsForB = await b.client.from('organizations').select('id').eq('id', a.orgId);
  check('B cannot read A organization', (aOrgsForB.data ?? []).length === 0, aOrgsForB.error?.message);

  const aOrgMembersForB = await b.client.from('org_members').select('id').eq('org_id', a.orgId);
  check('B cannot read A org members', (aOrgMembersForB.data ?? []).length === 0, aOrgMembersForB.error?.message);

  const aInvitesForB = await b.client.from('invitations').select('id').eq('org_id', a.orgId);
  check('B cannot read A invitations', (aInvitesForB.data ?? []).length === 0, aInvitesForB.error?.message);

  const aTeam = await a.client
    .from('teams')
    .insert({ org_id: a.orgId, name: 'A team' })
    .select('id')
    .single();
  check('A can create a team in its org', !aTeam.error && Boolean(aTeam.data), aTeam.error?.message);

  if (aTeam.data) {
    const aTeamMember = await a.client.from('team_members').insert({
      org_id: a.orgId,
      team_id: aTeam.data.id,
      user_id: a.userId,
      role: 'lead',
    });
    check('A can add a member to its team', !aTeamMember.error, aTeamMember.error?.message);

    const aTeamsForB = await b.client.from('teams').select('id').eq('org_id', a.orgId);
    check('B cannot read A teams', (aTeamsForB.data ?? []).length === 0, aTeamsForB.error?.message);

    const aTeamMembersForB = await b.client.from('team_members').select('id').eq('org_id', a.orgId);
    check('B cannot read A team members', (aTeamMembersForB.data ?? []).length === 0, aTeamMembersForB.error?.message);

    const teamInsertByB = await b.client
      .from('teams')
      .insert({ org_id: a.orgId, name: 'intruder' })
      .select('id');
    check('B cannot create a team in A', (teamInsertByB.data ?? []).length === 0, teamInsertByB.error?.message);

    const teamMemberInsertByB = await b.client
      .from('team_members')
      .insert({ org_id: a.orgId, team_id: aTeam.data.id, user_id: b.userId, role: 'member' })
      .select('id');
    check('B cannot add a team member to A', (teamMemberInsertByB.data ?? []).length === 0, teamMemberInsertByB.error?.message);

    const ownTeamMembers = await a.client.from('team_members').select('id').eq('org_id', a.orgId);
    check('A can read its own team members', (ownTeamMembers.data ?? []).length === 1, ownTeamMembers.error?.message);
  }

  const aProfilesForB = await b.client.schema('workos').from('search_profiles').select('id').eq('org_id', a.orgId);
  check('B cannot read A search profiles', (aProfilesForB.data ?? []).length === 0, aProfilesForB.error?.message);

  const aProfileByIdForB = await b.client.schema('workos').from('search_profiles').select('id').eq('id', a.profileId);
  check('B cannot read A profile by id', (aProfileByIdForB.data ?? []).length === 0, aProfileByIdForB.error?.message);

  const updateByB = await b.client
    .schema('workos').from('search_profiles')
    .update({ name: 'hacked' })
    .eq('id', a.profileId)
    .select('id');
  check('B cannot update A profile', (updateByB.data ?? []).length === 0, updateByB.error?.message);

  const inviteByB = await b.client.from('invitations').insert({
    org_id: a.orgId,
    email: 'attacker@example.test',
    role: 'admin',
    token_hash: randomUUID(),
    expires_at: new Date(Date.now() + 60_000).toISOString(),
  });
  check('B cannot create an invite in A', Boolean(inviteByB.error), inviteByB.error?.code);

  const ownProfiles = await a.client.schema('workos').from('search_profiles').select('id').eq('org_id', a.orgId);
  check('A can read its own profiles', (ownProfiles.data ?? []).length === 1, ownProfiles.error?.message);

  const ownOrgMembers = await a.client.from('org_members').select('id').eq('org_id', a.orgId);
  check('A can read its own org members', (ownOrgMembers.data ?? []).length === 1, ownOrgMembers.error?.message);

  const planUpdate = await a.client
    .from('organizations')
    .update({ plan: 'team' })
    .eq('id', a.orgId)
    .select('id,plan');
  const { data: orgAfter } = await admin.from('organizations').select('plan').eq('id', a.orgId).single();
  check(
    'A cannot self-upgrade the org plan directly',
    (planUpdate.data ?? []).length === 0 && orgAfter?.plan === 'free',
    planUpdate.error?.message,
  );

  const selfPromote = await a.client
    .from('org_members')
    .update({ role: 'owner' })
    .eq('org_id', a.orgId)
    .eq('user_id', a.userId)
    .select('role');
  const { data: membershipAfter } = await admin
    .from('org_members')
    .select('role')
    .eq('org_id', a.orgId)
    .eq('user_id', a.userId)
    .single();
  check(
    'A cannot change roles directly',
    (selfPromote.data ?? []).length === 0 && membershipAfter?.role === 'owner',
    selfPromote.error?.message,
  );

  const artifactInsert = await a.client.schema('workos').from('artifacts').insert({
    org_id: a.orgId,
    career_profile_id: a.careerProfileId,
    kind: 'resume',
    title: 'Direct write attempt',
    status: 'approved',
    content: {},
  });
  check('A cannot insert artifacts directly', Boolean(artifactInsert.error), artifactInsert.error?.code);

  const inviteInsert = await a.client.from('invitations').insert({
    org_id: a.orgId,
    email: 'bypass@example.test',
    role: 'admin',
    token_hash: randomUUID(),
    expires_at: new Date(Date.now() + 60_000).toISOString(),
  });
  check('A cannot insert invitations directly', Boolean(inviteInsert.error), inviteInsert.error?.code);

  // Cleanup (service role).
  for (const tenant of [a, b]) {
    await admin.schema('workos').from('search_profiles').delete().eq('org_id', tenant.orgId);
    await admin.schema('workos').from('career_profiles').delete().eq('org_id', tenant.orgId);
    await admin.from('organizations').delete().eq('id', tenant.orgId);
    await admin.auth.admin.deleteUser(tenant.userId);
  }

  const failed = results.filter((result) => !result.pass);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  if (failed.length > 0) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
