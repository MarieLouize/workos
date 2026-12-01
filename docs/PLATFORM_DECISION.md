# Platform Decision — Shared Supabase Project for Portfolio Apps

**Status:** accepted; local-first development with an optional free hosted deployment
**Date:** 2026-10-24
**Context:** solo operator, portfolio products, shared login, low traffic, one Supabase project preferred

> **Current direction:** WorkOS application tables live in the `workos` schema, not `public`. The project supports local development and a free hosted deployment. The platform-boundary rules below still apply when a hosted project is used.

## Decision

Use **one Supabase project** as a shared portfolio platform:

- **Auth:** shared `auth.users` and the same login across apps.
- **Platform tables:** `public.profiles`, `public.organizations`, `public.org_members`, plus shared RLS helpers.
- **WorkOS:** keeps its application tables in the `workos` schema.
- **Future apps:** get their **own Postgres schema** (for example `cadence`). Do not add new app tables to `public`.
- **Storage:** one bucket per app, org-prefixed paths.
- **Migrations:** one platform-owned migration history. Never let multiple independent apps push migrations to the same project.

This is a **shared platform**, not a shared database free-for-all.

```
Supabase project: portfolio
├── auth.users                 shared identity
├── public.profiles            shared profile
├── public.organizations       shared tenant boundary
├── public.org_members         shared roles
├── workos.*                   WorkOS application tables
├── cadence.*                  Cadence app tables (new)
├── learning.*                 Shared concepts, paths, assessments, mastery
└── storage
    ├── artifacts/             WorkOS PDFs
    └── cadence-assets/        Cadence assets
```

## Rules

### 1. One migration owner

- All shared migrations live in this repo under `supabase/migrations/`.
- Do not link a second repo to the same project and run `supabase db push` from it.
- If another app needs its own repo later, it must not own migrations for the shared project.
- Additive migrations only. Never edit a migration that has already been applied remotely.
- Never run `supabase db reset` against the shared remote. Local reset is fine.

### 2. Schema boundaries

- New apps use a dedicated schema named after the app (`cadence`, `atlas`, …).
- Cross-schema foreign keys are allowed only to `public.organizations` and `auth.users`.
- Apps must not read another app's schema directly.
- `learning` is the exception: a platform-owned shared schema for concept identity, paths, assessments, and mastery. Mindframe and Lucent may read it; only platform migrations write its global reference rows.
- Global reference content in `learning` (concepts, aliases, edges, sources, book expositions, explanations, canonical skills) is readable by authenticated users. Lucent repo excerpts and app-specific assessments carry `org_id`; learner state is always org-scoped.
- Reuse `public.is_org_member(org_id)` and `public.has_org_role(org_id, roles)` for tenancy.
- Expose schemas deliberately:
  - local: `supabase/config.toml` → `[api].schemas`
  - hosted: Dashboard → Project Settings → API → Exposed schemas
  - add `learning` to both when the shared learning schema is enabled
- Client usage:

```ts
createClient(url, anonKey, { db: { schema: 'cadence' } })
```

### 3. Auth

- One account works across apps, but **sessions are per origin** by default.
- Different deployed domains require separate sign-ins unless you deliberately build cookie/SSO sharing.
- Each app must register its own redirect URL:
  - `http://localhost:5173/auth/callback`
  - `https://workos.example.com/auth/callback`
  - `https://cadence.example.com/auth/callback`
- Authorization is **per app**:
  - org membership from `public.org_members`
  - app-specific roles in the app schema
  - app-specific resource ownership
- Do not use cross-project JWT tricks. If you ever split projects, use an external identity provider instead.

### 4. RLS is mandatory

- Enable RLS on every table, view, and function exposure.
- Default deny. Add explicit `select`, `insert`, `update`, `delete` policies.
- Every app row should carry `org_id`, `user_id`, or both.
- Writes require both role and ownership checks where relevant.
- Helpers must be `security definer`, `set search_path = public`, and granted only to `authenticated`/`service_role`.
- Do not put `service_role` keys in any frontend.
- Every new schema needs cross-app/tenant tests. `scripts/rls-check.ts` and `scripts/test-cadence-auth.ts` are the pattern.

### 5. Storage

- One bucket per app, for example `artifacts` (WorkOS) and `cadence-assets` (Cadence).
- Paths start with `org_id`.
- Storage policies mirror RLS membership checks.
- Use signed URLs. Never make a portfolio bucket public by default.
- Deleting an org should remove its storage prefix.

### 6. Usage and quotas

- Postgres, storage, bandwidth, and Realtime limits are shared across apps.
- Keep per-app usage counters separate if an app enforces plan limits.
- WorkOS usage counters are per org and per UTC month.
- Monitor database size before adding large media to the shared project.

### 7. Naming

- Schema name = app slug. No app prefix inside its own schema.
- Table names are plural (`cadence.notes`, `cadence.campaigns`).
- RLS helper functions stay in `public` with platform names.
- App-specific RPCs can live in the app schema; grant explicitly.

### 8. Environments and demo data

- One hosted project is acceptable for portfolio/demo use.
- Use a separate Supabase project for production if a real customer appears.
- Use separate **organizations** for each app's demo data.
- Never point two apps at the same demo org.
- Keep the public demo account `viewer`, not `owner`.

### 9. Secrets

- `SUPABASE_URL` and `anon` key are per project and shared by apps.
- `service_role` is shared but server-only. Use separate API/worker envs.
- LLM keys are shared across API/worker, never frontend.
- Rotate keys if a key touches a public repo or client bundle.

### 10. Backup and failure

- One database restore affects all apps. Accept this for portfolio scope.
- Enable Supabase backups/PITR before a public launch.
- Run a restore drill once.
- One project outage affects all portfolio apps. Accept this for portfolio scope.

## New app onboarding checklist

1. Add `<app-schema>/` migration in `supabase/migrations/` (create schema, grants, tables, RLS).
2. Grant `usage` on the schema to `anon`/`authenticated` only as needed.
3. Enable RLS and add membership/ownership policies.
4. Add the schema to exposed schemas (local config + hosted dashboard).
5. Generate types for the app.
6. Create the app's storage bucket + policies.
7. Add auth redirect URLs for every deployed origin.
8. Add a cross-tenant/auth smoke test.
9. Seed a dedicated demo org.
10. Document the app in this file.

Context model: [`CONTEXT_MODEL.md`](./CONTEXT_MODEL.md).

## Bootstrap note (this project)

The hosted project was initialized with `psql` through `SUPABASE_DB_POOLER_URL` because the
Supabase CLI wrapper failed in the development sandbox. All migrations `0001`–`0017` were applied,
the seed was loaded, and `supabase_migrations.schema_migrations` was populated so a working CLI can
continue from here.

The `cadence` schema was exposed with:

```sql
alter role authenticator set pgrst.db_schemas = 'public, graphql_public, cadence';
notify pgrst, 'reload config';
notify pgrst, 'reload schema';
```

For durability, also add `cadence` under **Project Settings → API → Exposed schemas** in the
Supabase dashboard.

## Cadence shared-auth test

Migration `0016_cadence_schema.sql` adds a minimal `cadence.notes` table for the pattern.

Test:

```bash
# Requires .env with SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY
npx supabase db push        # applies 0016
npm run test:cadence-auth
```

What it proves:

- a user created in shared Supabase Auth can sign in,
- that same identity writes to the `cadence` schema,
- another shared-auth user in a different org cannot read or write the first note.

This is the shared-auth/schema-isolation test, **not** a full migration of the legacy Cadence local database. Migrating Cadence's sql.js data is a separate milestone.

## Cadence migration note

The existing `~/cadence` app is local-first (`sql.js`) and has no auth. Do not half-migrate it:

- First prove the shared-auth + schema pattern with `cadence.notes`.
- Then choose one:
  1. **Dual-write/export:** keep local Cadence, export to `cadence.*` Supabase tables.
  2. **Rebuild Cadence on the shared platform:** replace sql.js writes with Supabase plus API/worker for LLM.
- Keep the legacy app runnable until the new path is proven.

## Exit criteria

Split an app into its own Supabase project when any of these become true:

- it has real external users or billing,
- its data volume or Realtime load affects other apps,
- its RLS blast radius becomes unacceptable,
- it needs a different backup/retention policy,
- or you need independent deploy/rollback cadence.

Because each app is schema-isolated and uses shared auth, extraction is a copy of one schema plus storage, not a rewrite.
