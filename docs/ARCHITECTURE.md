# Architecture

WorkOS is an npm-workspaces monorepo with three runtime apps and three shared packages.

## Runtime shape

```text
Browser
  |
  | Supabase Auth + direct reads/subscriptions
  | + /api requests through the Vite proxy
  v
apps/web (React + Vite)
  |
  | Authorization: Bearer <Supabase access token>
  | X-Org-Id: <active organization>
  v
apps/api (Express)
  |
  | service-role access for privileged writes
  v
Supabase Postgres
  ^
  |
apps/worker (Node) -- claims jobs from workos.jobs
```

The browser talks to Supabase directly for auth, simple reads, and realtime. It calls the API for privileged or multi-step operations such as sync orchestration, membership changes, billing/usage checks, PDF generation, and audit-sensitive writes.

## Applications

### `apps/web`

React single-page app built with Vite.

- Auth session and organization switching
- Onboarding, Context, Hunt, Opportunities, Studio, Publish, Insights, Settings, Sync
- Supabase realtime subscriptions for run progress
- API calls through `src/lib/api/client.ts`

### `apps/api`

Express API. It verifies the Supabase access token, resolves the active organization from `X-Org-Id`, checks membership/roles, and uses the service-role client for privileged operations.

Important route groups:

- `/health`
- `/v1/orgs/:orgId/...`
- search profiles, runs, sync, opportunities, applications, artifacts, members, invitations, audit, usage, exports

### `apps/worker`

Long-running Node process. It claims queued jobs from `workos.jobs`, runs scraping and generation work, updates run state, and retries failed jobs with backoff.

The worker also runs the sync scheduler. A single scheduled sync fans out into one scrape run per active search profile.

## Packages

| Package | Responsibility |
| --- | --- |
| `packages/core` | Search profile schema, direction presets, classifier, scoring, dedupe, artifact schemas |
| `packages/db` | Supabase clients and generated database types |
| `packages/llm` | Provider interface and prompt helpers |

The API and worker bundle workspace packages during `tsup` builds, so production builds do not rely on workspace symlinks at runtime.

## Database schemas

### `public`

Identity and tenancy:

- `profiles`
- `organizations`
- `org_members`
- `teams`
- `team_members`
- `invitations`
- RLS helper functions such as `is_org_member`, `has_org_role`, `org_role`

All application tables reference `public.organizations` as the tenant boundary.

### `workos`

The WorkOS application schema:

- Context: `career_profiles`, `context_facts`, `context_documents`
- Hunt: `direction_presets`, `search_profiles`, `search_profile_versions`, `target_companies`, `scrape_runs`, `scrape_run_items`, `opportunities`, `applications`
- Sync: `sync_schedule`, `sync_runs`
- Background work: `jobs`
- Output: `artifacts`, `artifact_claims`
- Operations: `llm_runs`, `usage_counters`, `audit_log`, `notifications`
- Publish: `signals`, `content_pieces`, `post_metrics`

### `cadence` and `learning`

- `cadence` is a small schema used to prove that another app can reuse the same auth and organization model without sharing application tables.
- `learning` holds shared reference data used by the learning/Mindframe side of the platform. It is not core to the Hunt/Publish flow.

## Multi-tenancy and auth

Supabase Auth owns users. `public.organizations` is the tenant boundary.

Every organization-owned row carries `org_id`. Row-level security policies use shared helper functions to decide access. The browser only has the anon key; the API and worker hold the service role key.

The API also enforces membership and role checks before using the service-role client. RLS is a second line of defense, not the only one.

## Hunt data flow

```text
Search profile(s) + built-in default EMEA profile
  -> sync run
  -> one scrape run per active profile and the default profile
  -> source adapters fetch jobs
  -> classifier scores each item
  -> dedupe against existing opportunities
  -> opportunities + run stats
  -> user shortlists/applies/rejects
  -> application notes and artifacts
```

The built-in default profile is defined in `packages/core/src/search-profile.ts` as `defaultEmeaProfileConfig()`. It does not depend on any stored search profile or Hunt setting. It targets entry-to-mid tech and customer support roles, plus any other entry-to-mid EMEA role.

Every scraped job is also checked with `isEmeaFriendly()` before it is stored. Listings that are US-only, Americas-only, APAC-only, or otherwise restricted outside EMEA/worldwide/Africa are skipped.

Source adapters live in `apps/worker/src/sources`. Source metadata is defined centrally in `packages/core/src/search-profile.ts`.

## Publish data flow

```text
Context facts and career profile
  -> content signals
  -> content piece draft
  -> artifact and claim ledger
  -> review/export
  -> optional post metrics
```

Artifacts are grounded in context facts. The artifact claim ledger records which evidence supports generated text.

## Job queue

Jobs are rows in `workos.jobs`.

- The API or scheduler inserts a queued job.
- The worker calls `claim_job` to lock one job.
- Successful jobs call `finish_job`.
- Failed jobs are retried with backoff until `max_attempts`.
- Stale locked jobs are reaped by the worker.

Scrape jobs carry a `runId`. The worker loads the run, executes the profile config, and updates run and sync status through database triggers.

## Development and deployment

Local development uses the full Supabase stack via the Supabase CLI.

The free hosted deployment keeps the same boundaries:

- managed Supabase for Postgres, Auth, Storage, and Realtime
- Vercel Hobby for the static web app and `/api` serverless functions
- GitHub Actions scheduled workflow for the worker

The API and worker use the same Supabase service role and job queue in both environments. See [Free deployment](./DEPLOYMENT.md).
