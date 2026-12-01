# Live Verification Checklist

Run this on a machine with Docker and the Supabase CLI. The sandbox used to build this project
could not complete the Vite production build and had no Docker, so these checks are the remaining
gap between “typechecked” and “verified live.”

## Setup

```bash
cd ~/workos-saas
cp .env.example .env
# Fill SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY,
# VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY, WEB_APP_URL
npm install
supabase start
supabase db reset          # applies 0001–0015 + seed presets
npm run db:types           # regenerate database.generated.ts (keep the wrapper)
npm run typecheck
npm test
npm run build              # includes the web production build
```

Optional demo:

```bash
npm run db:demo
```

## Security and tenancy

- [ ] Two users in two orgs cannot read each other’s orgs, profiles, opportunities, artifacts, or content.
- [ ] `npm run test:rls` passes all cross-tenant checks.
- [ ] A member cannot self-promote, invite directly, insert artifacts directly, or change the org plan.
- [ ] Last active owner cannot be demoted or removed.
- [ ] Owners must transfer ownership before leaving.
- [ ] Storage URLs are signed and expire.
- [ ] Deleted orgs remove memberships/data; auth accounts remain.

## Config and search

- [ ] Search Studio edits update the live preview and validation.
- [ ] Weights must total 100; normalize works.
- [ ] Save creates a new version snapshot.
- [ ] Dry-run server count equals the local preview.
- [ ] Active search-profile limit triggers on the plan boundary.
- [ ] Playground permalink reproduces the classification.

## Runs and pipeline

- [ ] Greenhouse/Lever/Ashby/RSS/HN adapters fetch without crashing other sources.
- [ ] Run progress and source health update live.
- [ ] Cancellation stops between sources; queued jobs are cancelled.
- [ ] Retry reuses the original config snapshot.
- [ ] Re-scrape updates instead of duplicating and preserves card status.
- [ ] Run diff reports added/removed/changed correctly.
- [ ] Scheduled profile enqueues once at the cron time and respects the monthly limit.

## Grounded artifacts

- [ ] Import resume creates unverified facts; verify some.
- [ ] Generate with `LLM_PROVIDER=deterministic`; every block cites a fact.
- [ ] Break a number or remove a citation; audit blocks approval/export.
- [ ] Save re-audits and replaces the claim ledger.
- [ ] Approve then export PDF; signed URL opens.
- [ ] Regenerate creates a new artifact; diff vs base works.
- [ ] Configure a real provider key; confirm `llm_runs.status = succeeded` and cost is recorded.
- [ ] Provider failure falls back to deterministic and logs the error.

## Publish and insights

- [ ] Capture a signal; draft content; citations resolve to fact keys.
- [ ] Approve, schedule, mark posted, capture metrics.
- [ ] Calendar and content statuses update.
- [ ] Insights show source yield, cross-loop coverage, grounding, content calibration, and LLM cost.
- [ ] Usage tab matches actual counts/limits.

## Ops

- [ ] Audit log shows member, run, artifact, content, export, and invite events.
- [ ] Export JSON includes all major tables.
- [ ] Demo org seeds, can be deleted, and can be reseeded.

## Known limits to state honestly

- Posting is manual; no platform publishing APIs.
- Artifact generation is synchronous.
- Signals are manual.
- Content claims are citation-validated but not claim-by-claim audited.
- Scheduler requires the worker process.
- PDFs are single-column ATS.
