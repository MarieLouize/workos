# Phase 5 — Publish, Scheduling, Insights, Demo

**Status:** implemented and typechecked. Live checks require Supabase + worker.

## Publish module

Flow: **SIGNAL → DRAFT → APPROVE → SCHEDULE → POSTED → MEASURED**.

- Signals: manual capture (title, URL, context). Status `new`/`saved`/`used`/`rejected`.
- Drafts use the same context facts and voice samples as Studio.
- Every draft must cite at least one known context fact; unknown citations fall back to deterministic drafting.
- Draft JSON: `{ angle, body, expectedOutcome: { metric, target }, factIds }`.
- Platform-aware prompts (LinkedIn, X, Instagram, Threads, Blog, other) and format guidance
  (single, thread, card, reply, article).
- Deterministic fallback works with no LLM key.
- `content_pieces` now stores `fact_ids`, `angle`, `model`, and `prompt_version` (migration `0015`).
- Editing the body resets approval to `draft`.
- Approve, schedule, mark posted with URL, capture metrics for impressions/likes/comments/saves/clicks/replies.
- Expected-vs-actual calibration is available in Insights.

UI: `/:orgSlug/publish`

- Queue board across statuses.
- Draft composer with optional signal.
- Signals tab with “Draft from this”.
- Calendar tab for scheduled pieces.
- Content dialog with body editor, citations, schedule, posted URL, and metrics capture.

## Scheduling activation

Worker scheduler (`apps/worker/src/pipeline/scheduler.ts`):

- Runs every `SCHEDULER_POLL_MS` (default 60s) when `SCHEDULER_ENABLED=true`.
- Evaluates each active search profile’s cron + timezone using `cron-parser`.
- Uses `last_run_at` (or profile creation time) to find the next due occurrence.
- Skips when an active run exists, when the monthly run limit is reached, or when the cron is invalid.
- Enqueues a `scrape_profile` job with the frozen config snapshot and trigger `schedule`.
- Updates `last_run_at` and usage immediately, so failures cannot loop every tick.
- Writes an audit entry.
- Idempotency is backed by the active-run unique index and the scheduler’s re-entry guard.

Tests cover daily rolls, timezone handling, invalid cron, and due detection.

## Insights

`GET /v1/orgs/:orgId/insights` aggregates:

- Runs: totals, success rate, source yield (fetched/matched/failed).
- Opportunities: status, direction, average fit.
- Cross-loop coverage: applied jobs that have at least one artifact.
- Artifacts: status counts, claim support, grounding pass rate.
- LLM: runs, tokens, cost, fallback rate, provider breakdown.
- Content: status/platform counts, expectation hit rate, engagement totals.

UI: `/:orgSlug/insights`

- Top stats, source-yield bars, cross-loop coverage, grounding, content calibration,
  engagement, and LLM cost/reliability.
- Empty state guides the next action.

## Demo workspace

```bash
SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... npm run db:demo
```

- Creates or finds `demo@workos.local` and prints credentials.
- Creates a `pro` demo org (`demo-career-os` by default), career profile, verified/unverified facts,
  a search profile, a completed run, opportunities, artifacts + claims, signals, content at every
  stage, post metrics, usage counters, and audit entries.
- Clearly labeled demo fixture data; no live scraping is performed.
- Idempotent: skips if the demo org already exists.
- Delete/reseed from Settings → Data.

Optional env: `DEMO_EMAIL`, `DEMO_PASSWORD`, `DEMO_ORG_SLUG`, `DEMO_ORG_NAME`.

## Migrations

- `0015_content_trace.sql` — content citations and generation trace.

## Verification

```bash
npm test --workspace @workos/core     # 31
npm test --workspace @workos/llm      # 7
npm test --workspace @workos/worker   # 17 (sources + scheduler)
npm test --workspace @workos/api      # 16
npm run typecheck
npm run build --workspace @workos/api
npm run build --workspace @workos/worker
npm run build --workspace @workos/llm
```

Migrations 0001–0015 parse successfully; production dependency audit is clean.

## Manual checklist (Docker + Supabase)

1. `npm run db:reset`.
2. Set `LLM_PROVIDER=deterministic`; run `npm run db:demo`.
3. Sign in with the printed demo credentials; open Today, Pipeline, Studio, Publish, Insights.
4. In Publish, draft from a signal; confirm citations and expected metric.
5. Approve, schedule for tomorrow, mark posted, capture metrics; confirm Calendar and Insights update.
6. In Insights, verify source yield, grounding pass rate, content calibration, and LLM cost.
7. Set a profile cron to a near-future minute, enable the worker, and confirm a scheduled run appears.
8. Confirm a due profile with a monthly run limit reached is skipped.
9. Delete the demo org from Settings → Data; re-run `npm run db:demo`.

## Intentional limits

- Posting is manual; no platform publishing APIs.
- Signals are manual; adapters can be added later.
- Content citations are validated against known fact IDs, but there is no claim-by-claim vocabulary/number audit like artifacts.
- Scheduler requires the worker process to be running; there is no pg_cron fallback.
- Demo data is fixture data and must stay labeled as such.
- Web production build was not re-run in this sandbox due to memory-triggered restarts; typecheck passes.

## Next: Phase 6 (portfolio hardening)

- Run the full live checklist on a Docker-capable machine.
- Seed screenshots/demo video and write the case study.
- Add route-level code splitting for Studio/Publish/Insights.
- Optional: artifact generation queueing, platform publishing APIs, pg_cron fallback.
