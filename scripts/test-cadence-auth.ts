/**
 * Shared-auth + second-schema smoke test.
 *
 *   SUPABASE_URL=... SUPABASE_ANON_KEY=... SUPABASE_SERVICE_ROLE_KEY=... \
 *     npm run test:cadence-auth
 *
 * Requires migration 0016 and the `cadence` schema exposed to PostgREST.
 */
import './websocket.js';
import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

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
  cadence: SupabaseClient<any, 'public', 'cadence'>;
}

const results: Array<{ name: string; pass: boolean; detail?: string }> = [];

function check(name: string, pass: boolean, detail?: string) {
  results.push({ name, pass, detail });
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
}

async function makeTenant(label: string): Promise<Tenant> {
  const email = `cadence-auth-${label}-${randomUUID().slice(0, 8)}@example.test`;
  const password = `test-${randomUUID()}`;

  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (createError || !created.user) throw createError ?? new Error('user not created');

  const publicClient = createClient(url!, anonKey!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: signedIn, error: signInError } = await publicClient.auth.signInWithPassword({
    email,
    password,
  });
  if (signInError || !signedIn.session) throw signInError ?? new Error('sign-in failed');

  check(
    `${label}: shared auth returns the created identity`,
    signedIn.user.id === created.user.id,
    signedIn.user.id,
  );

  const orgSlug = `cadence-${label}-${randomUUID().slice(0, 8)}`;
  const { data: orgId, error: orgError } = await publicClient.rpc('create_organization', {
    p_name: `Cadence ${label}`,
    p_slug: orgSlug,
  });
  if (orgError) throw orgError;

  const cadence = createClient(url!, anonKey!, {
    db: { schema: 'cadence' },
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      headers: { Authorization: `Bearer ${signedIn.session.access_token}` },
    },
  });

  return {
    email,
    password,
    userId: created.user.id,
    orgId: orgId as string,
    orgSlug,
    cadence,
  };
}

async function main() {
  const a = await makeTenant('a');
  const b = await makeTenant('b');

  const { data: note, error: noteError } = await a.cadence
    .from('notes')
    .insert({
      org_id: a.orgId,
      user_id: a.userId,
      title: 'Cadence note from shared auth',
      body: 'This row lives in cadence.notes but uses public.organizations membership.',
    })
    .select('*')
    .single();

  check('A can write to the cadence schema with the shared session', !noteError && Boolean(note), noteError?.message);

  const { data: ownRead, error: ownReadError } = await a.cadence
    .from('notes')
    .select('id,title')
    .eq('id', note?.id ?? randomUUID());
  check('A can read its own cadence note', (ownRead ?? []).length === 1, ownReadError?.message);

  const { data: crossRead, error: crossReadError } = await b.cadence
    .from('notes')
    .select('id')
    .eq('id', note?.id ?? randomUUID());
  check('B cannot read A cadence note', (crossRead ?? []).length === 0, crossReadError?.message);

  const { error: crossWriteError } = await b.cadence.from('notes').insert({
    org_id: a.orgId,
    user_id: b.userId,
    title: 'Cross-tenant write attempt',
    body: 'Should be blocked by RLS.',
  });
  check('B cannot write into A organization', Boolean(crossWriteError), crossWriteError?.code);

  const { data: bOwn, error: bOwnError } = await b.cadence
    .from('notes')
    .insert({
      org_id: b.orgId,
      user_id: b.userId,
      title: 'B own note',
      body: 'Valid write in B organization.',
    })
    .select('id')
    .single();
  check('B can write to its own cadence organization', !bOwnError && Boolean(bOwn), bOwnError?.message);

  for (const tenant of [a, b]) {
    await admin.from('organizations').delete().eq('id', tenant.orgId);
    await admin.auth.admin.deleteUser(tenant.userId);
  }

  const failed = results.filter((result) => !result.pass);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  if (failed.length > 0) {
    console.error(
      '\nIf the cadence schema is not found, add it to Exposed schemas in the Supabase dashboard (and config.toml locally), then reload PostgREST.',
    );
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
