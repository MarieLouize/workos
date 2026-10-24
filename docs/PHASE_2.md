# Phase 2 — Scraping, Runs, and Pipeline

**Status:** implemented and typechecked. Live scraping requires a running Supabase instance and worker; this environment has no Docker.

## Shipped

### Source adapters

Implemented behind `apps/worker/src/sources`:

| Type | API | Notes |
|---|---|---|
| `greenhouse` | `boards-api.greenhouse.io` | Board slugs; HTML-decoded content; metadata tags |
| `lever` | `api.lever.co/v0/postings` | Structured salary ranges and categories |
| `ashby` | `api.ashbyhq.com/posting-api` | Compensation summary parsing |
| `rss` | Any RSS/Atom feed URL | Feed parsing, salary extraction, SSRF protection |
| `hackernews` | Algolia + Firebase HN API | Finds the latest "Who is hiring" thread, parses comments |

Adapter guarantees:

- Timeouts, size caps, user agent, per-source error isolation.
- Manual redirect handling with public-host checks on every hop.
- Blocked private/loopback addresses for user-supplied feed URLs.
- Salary extraction that refuses implausible hourly figures.
- Normalization into a single `RawJob` shape.

### Run pipeline

`apps/worker/src/pipeline/run.ts`:

1. Load the queued run and its **immutable config snapshot**.
2. Load context facts for skills and target titles.
3. Run each enabled source with the profile's max-results limit.
4. Score with the shared `scoreJob` core.
5. Keep only matched jobs (direction + no hard exclusion); count skipped.
6. Deduplicate via the shared hash, insert new opportunities, update existing scraped fields without resetting user status.
7. Write a `scrape_run_items` ledger row per opportunity for run diffs.
8. Publish live stats after every source.
9. Respect cancellation between sources and before persistence.
10. Mark completed/failed, preserve partial-source errors, update `last_run_at`.

Safety/quality:

- Config is frozen at enqueue time; editing a profile cannot change an in-flight run.
- One active run per profile enforced by a partial unique index and API check.
- User-edited opportunity status is never overwritten by a re-scrape.
- Source failures do not fail a run if another source succeeded.
- A retry reuses the original config snapshot for reproducibility.

### API

```
POST /v1/orgs/:orgId/search-profiles/:profileId/run
POST /v1/orgs/:orgId/runs/:runId/cancel
POST /v1/orgs/:orgId/runs/:runId/retry
GET  /v1/orgs/:orgId/runs/:runId/diff
```

- Role-gated (`owner`, `admin`, `member`); viewers are read-only.
- Run creation returns 409 when a run is already active.
- Cancel marks the run and queued job cancelled; a running worker stops safely.
- Diff compares `scrape_run_items` for the run and the previous completed run:
  added, removed, changed (score/direction), unchanged.
- Audit entries on queue/cancel.

### Web

**Search Studio → Runs panel**

- Run now, using the saved snapshot (disabled with unsaved edits or a paused profile).
- Live status with polling + Supabase Realtime invalidation.
- Per-source health: status, fetched/new/updated/skipped, duration, errors.
- Cancel and retry.
- Run diff with added/removed/changed/unchanged counts and top rows.

**Pipeline**

- Kanban: New → Shortlisted → Applied → Rejected → Archived.
- Search and direction filters.
- Cards show fit score, direction, seniority, location, salary, age, and evidence terms.
- Detail dialog: rationale, evidence chips, weighted score breakdown, stored exclusion reasons, listing link.
- Status actions update through RLS-protected Supabase writes.
- Realtime invalidation when opportunities change.
- Source health summary from recent runs.

### Schema

- `scrape_run_items` ledger (migration `0008`).
- Partial unique index for one active run per profile (migration `0009`).
- Existing `scrape_runs`, `opportunities`, and `jobs` tables now exercised end to end.

## Verification

```bash
npm test --workspace @workos/core     # 18 core tests
npm test --workspace @workos/worker   # 12 adapter/parsing tests
npm test --workspace @workos/api      # 7 route/auth tests
npm run typecheck
npm run build --workspace @workos/web
npm run build --workspace @workos/api
npm run build --workspace @workos/worker
```

Web build: ~203KB gzip initial.

## Manual checklist (Docker + Supabase)

1. `npm run db:reset` to apply migrations 0008 and 0009.
2. Configure a profile with a Greenhouse board slug (e.g. `gitlab`) or an RSS feed.
3. Save, then Run now in Search Studio.
4. Watch the run progress and per-source stats.
5. Confirm matched jobs appear in Pipeline; verify no excluded/unclassified jobs were stored.
6. Run again; confirm duplicates are updated, not inserted.
7. Cancel a run mid-flight; confirm it stops and the job does not remain queued.
8. Retry a failed/cancelled run; confirm it uses the same config snapshot.
9. Open a completed run's diff; confirm added/removed/changed counts match.
10. Change a card's status in Pipeline; re-run the profile and confirm the status survives.

## Intentional limits

- URL paste and email-alert adapters are not enabled in the UI yet; they need their own safety review.
- Workable is not implemented.
- HN comment parsing is heuristic and should be treated as best-effort.
- Applied status does not yet create an `applications` row or artifact flow; that belongs with Studio/Phase 3.
- Schedules are stored but not activated; `pg_cron`/scheduled enqueue is a follow-up.
- Run logs are stats, not a full per-item audit.

## Next: Phase 3

1. Context Graph editor and resume import.
2. LLM provider seam with real providers + deterministic fallback.
3. Grounded artifact generation, claim ledger, citation UI.
4. Artifact Studio with diff vs base, approval, and PDF export.
5. Eval fixtures and grounding pass-rate reporting.
