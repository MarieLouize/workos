# Phase 0 — Foundation

**Status:** scaffolded and typechecked. Not yet run against a live Supabase instance in this environment.
**Date:** 2026-10-21

## What exists

### Monorepo

| Path | Purpose |
|---|---|
| `apps/web` | React 18 + TS + Vite SPA, auth, onboarding, app shell, Hunt, Search Studio lite, Context, Settings |
| `apps/api` | Express API: JWT verification, org membership resolution, classify, invitations |
| `apps/worker` | Durable queue consumer (`claim_job`, retries, stale lock reaping) |
| `packages/core` | Zod config schema, deterministic classifier, seniority, geo, scoring, dedupe |
| `packages/db` | Supabase client factories + hand-written DB types until generation |
| `packages/llm` | Provider seam + deterministic fallback + prompt versions |
| `supabase/` | 7 migrations, seed presets, RLS test script |
| `scripts/rls-check.ts` | Cross-tenant isolation proof |

### Multi-tenancy

- `organizations` is the tenant boundary. Every tenant table carries `org_id`.
- `org_members` roles: `owner`, `admin`, `member`, `viewer`.
- RLS helpers: `is_org_member`, `has_org_role`, `org_role`, `shares_org_with`.
- Composite foreign keys (`career_profile_id, org_id`) prevent cross-tenant references.
- Direct `org_members` inserts are disabled; membership is created by `create_organization` / `accept_invitation`.
- API verifies the Supabase JWT, resolves the org from the route/header, then checks active membership with the service role.
- Invitations are hashed, expiring, email-matched tokens; acceptance is an RPC.

### Config engine

- `search_profiles.config` is validated by `searchProfileConfigSchema`.
- Every config change creates a row in `search_profile_versions` via trigger.
- Scrape runs will store an immutable `config_snapshot` (table ready).
- The classifier returns direction, confidence, evidence terms, rejected-by terms, seniority, and geo.
- Scoring returns a weighted, explainable breakdown driven by the profile.
- `packages/core` is isomorphic: the browser test bench and the worker use the same code.

### Web routes

```
/login
/auth/callback
/invite/:token
/onboarding
/:orgSlug/today
/:orgSlug/hunt
/:orgSlug/hunt/profiles/:profileId   ← live classifier test bench
/:orgSlug/pipeline                   ← Phase 2 placeholder
/:orgSlug/studio                     ← Phase 3 placeholder
/:orgSlug/publish                    ← Phase 5 placeholder
/:orgSlug/insights                   ← Phase 5 placeholder
/:orgSlug/settings
/:orgSlug/settings/context
```

## Run it

```bash
cd ~/workos-saas
npm install
cp .env.example .env
# fill SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY,
# and the matching VITE_ vars

npm run db:start      # requires Docker
npm run db:reset      # applies migrations + seed
npm run db:types      # regenerate packages/db/src/database.types.ts
npm run dev           # web :5173, api :8787, worker
```

Root `.env` is loaded by API/worker (explicit path) and by Vite (`envDir`). `apps/web`
only receives variables prefixed with `VITE_`.

## Verification

```bash
npm test --workspace @workos/core        # 14 tests
npm test --workspace @workos/api         # 4 tests
npm run typecheck                      # runs per package
npm run build --workspace @workos/web        # production build
npm run test:rls                          # needs running Supabase + server keys
```

SQL files were parsed with `pglast` (PostgreSQL 16 parser). Runtime migration execution
was not possible here because the environment has no Docker and the local Postgres
bootstrap stalled; run `npm run db:reset` on a machine with Docker before building Phase 1.

## Manual checklist once Supabase is running

1. Sign up with email/password; confirm the profile row appears.
2. Create a workspace; verify `organizations` + owner `org_members` + career profile + starter search.
3. Open Hunt → profile → run the test bench. Confirm explains/rejects behave.
4. Change a keyword in the stored config (SQL or future editor); confirm a new version row.
5. Add a context fact; confirm `verified` and evidence survive.
6. Invite a second user; open the invite link; accept; confirm membership.
7. Sign in as the second user and attempt to read the first org via the Supabase client. Expect zero rows.
8. Attempt to call `/v1/orgs/<other-org>/classify` with a valid token. Expect 403.
9. Confirm the worker claims a `noop` job and completes it.

## Known gaps (intentional)

- No live scraping adapters yet (Phase 2).
- No artifact generation UI or claim ledger UI yet (Phase 3).
- Search Studio is read-only + test bench; the visual builder lands in Phase 1.
- No email delivery for invites; the API returns a shareable link.
- Supabase DB types are hand-written until `npm run db:types` runs.
- No billing/checkout.
- The legacy `~/workos` and `~/cadence` apps are untouched.

## Next: Phase 1

1. Search Studio builder: editable directions (keyword chips, exclude, min score), seniority, regions, sources, weights, schedule.
2. Live preview against cached fixture jobs with match counts and "why".
3. Dry-run endpoint (no writes) and run diff.
4. Config validation errors mapped to fields.
5. Playground permalink with profile + sample job.
