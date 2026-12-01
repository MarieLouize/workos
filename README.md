# WorkOS SaaS

One multi-tenant career OS: **Hunt** (jobs) and **Publish** (social/content), sharing an evidence-backed context graph.

See [`docs/SAAS_V2_PLAN.md`](./docs/SAAS_V2_PLAN.md) for the full decision record and roadmap.
Phase notes: [`docs/PHASE_0.md`](./docs/PHASE_0.md) · [`docs/PHASE_1.md`](./docs/PHASE_1.md) · [`docs/PHASE_2.md`](./docs/PHASE_2.md) · [`docs/PHASE_3.md`](./docs/PHASE_3.md) · [`docs/PHASE_4.md`](./docs/PHASE_4.md) · [`docs/PHASE_5.md`](./docs/PHASE_5.md).
Portfolio: [`docs/CASE_STUDY.md`](./docs/CASE_STUDY.md) · [`docs/DEMO_SCRIPT.md`](./docs/DEMO_SCRIPT.md) · [`docs/LIVE_CHECKLIST.md`](./docs/LIVE_CHECKLIST.md).
Platform: [`docs/PLATFORM_DECISION.md`](./docs/PLATFORM_DECISION.md).
Context: [`docs/CONTEXT_MODEL.md`](./docs/CONTEXT_MODEL.md).

## Stack

- React + TypeScript + Vite
- Supabase: Postgres, Auth, Storage, Realtime
- Node API (Express) + worker for scraping and LLM jobs
- Shared `@workos/core` for config schemas, classification, scoring, dedupe

## Quick start

```bash
npm install
cp .env.example .env          # fill in Supabase keys
npm run db:start                 # local Supabase (Docker required)
npm run db:reset                 # apply migrations + seed
npm run db:types                 # regenerate generated DB types (local Supabase)
npm run db:demo                  # optional: seed the labeled demo workspace
npm run dev                      # web :5173, api :8787, worker
```

Web: http://localhost:5173

## Database types

`packages/db/src/database.generated.ts` is generated from the live schema.
`packages/db/src/database.types.ts` wraps it to narrow CHECK-constrained text columns
(roles, statuses, plan, kind) back into the unions the app relies on.

Regenerate with a Docker-capable local Supabase:

```bash
npm run db:types
```

Do not point the generator at `database.types.ts`; that file is the stable wrapper.

## Layout

```
apps/web        React SPA
apps/api        privileged orchestration API
apps/worker     job queue consumer
packages/core   isomorphic config/classifier/scoring
packages/db     Supabase clients + generated types
packages/llm    provider seam + prompts
supabase        migrations, seed, RLS tests
```

## Status

- [x] Monorepo scaffold
- [x] Shared config schema + deterministic classifier + scoring + dedupe
- [x] Supabase migrations: tenancy, RLS, context, config, runs, artifacts, queue
- [x] Auth-aware API with org resolution
- [x] Worker queue skeleton
- [x] Web auth + onboarding + app shell
- [~] RLS cross-org test script (`npm run test:rls`) — RLS is now enabled on every public table (tenancy tables fixed in `0020_identity_rls.sql`); the script still needs a live local Supabase to run
- [x] Cross-tenant schema constraints (composite FKs) and API membership checks
- [x] Phase 1: editable Search Studio, live fixture preview, server dry-run, permalink playground
- [x] Version history with load-into-editor
- [x] Phase 2: source adapters, run pipeline, dedupe, live progress, pipeline kanban, source health, run diff
- [x] Phase 3: context import, LLM providers, grounded artifacts, claim ledger, Studio, export, diff
- [x] Phase 4: plan limits, usage metering, member/team admin, audit viewer, export/delete
- [x] Phase 5: Publish module, scheduler activation, cross-loop insights, demo seed
- [x] Phase 6: route splitting, error boundary, CI, case study, demo script, live checklist
- [ ] Remaining: run the live checklist on Docker and capture screenshots/video
