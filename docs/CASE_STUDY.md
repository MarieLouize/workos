# WorkOS — Case Study

## Problem

Job search and social/content operations are usually separate tools. Both depend on the same
fragile inputs: who you are, what you can prove, what you want, and what you can realistically do.
Most job tools also hardcode taxonomies, and most “AI resume” tools invent facts.

WorkOS is a multi-tenant career OS that keeps one evidence-backed context graph and runs two loops
on top of it:

- **Hunt** — configurable job discovery, explainable fit, application artifacts.
- **Publish** — signals, grounded content, approval, scheduling, measurement.

## What I built

- Configurable search profiles with user-editable directions, keywords, seniority, regions, sources,
  scoring weights, filters, and schedule.
- A shared deterministic core used by the browser preview, API, and worker.
- Source adapters for Greenhouse, Lever, Ashby, RSS/Atom, and Hacker News.
- A durable worker queue for scraping, run progress, cancellation, retries, dedupe, and run diffs.
- Context import from resumes/bios into structured, reviewable facts.
- Provider-agnostic LLM drafting with deterministic fallback.
- A claim-level grounding audit that blocks unsupported artifacts from approval/export.
- Artifact Studio with citations, PDF export, regeneration, and diff.
- Publish with signals, drafts, approvals, schedules, posted URLs, metrics, and calibration.
- Multi-tenant plans, usage metering, roles, last-owner protection, audit viewer, export, and deletion.
- A labeled demo seed and CI/verification tooling.

## Architecture

```mermaid
flowchart LR
  Browser[React + TS SPA] -->|JWT + RLS| Supabase[(Supabase Postgres\nAuth · Storage · Realtime)]
  Browser -->|privileged actions| API[Node API]
  API --> Supabase
  API --> LLM[Anthropic / OpenAI / DeepSeek\nor deterministic fallback]
  Worker[Node Worker] --> Supabase
  Worker --> Sources[Greenhouse · Lever · Ashby\nRSS · Hacker News]
  Worker --> LLM
  Scheduler[Cron Scheduler] --> Worker
```

Write paths are split deliberately:

- Simple RLS-safe CRUD goes directly to Supabase.
- Long-running, privileged, audited, or grounding-sensitive work goes through the API or worker.

Shared `@workos/core` owns config schemas, classification, scoring, dedupe, run stats, artifact
content, grounding audit, content schemas, and plan limits. That makes the browser preview and the
server pipeline use the same logic.

## Multi-tenant security

- `org_id` on every tenant table.
- RLS helpers (`is_org_member`, `has_org_role`, `shares_org_with`).
- Composite FKs (`id, org_id`) to prevent cross-tenant references.
- Service role is server-only; the API verifies JWTs and resolves membership before privileged writes.
- Direct policies removed for role changes, invitation writes, org plan changes, and artifact writes.
- Last-owner protection trigger, active-run uniqueness, active-profile limits.
- Storage paths are org-prefixed with RLS policies and signed URLs.
- `scripts/rls-check.ts` creates two real tenants and asserts cross-tenant denial and write-boundary denial.

## Config engine

A search profile stores validated JSON:

- directions with weighted title/body/exclude keywords and min score
- seniority include/exclude and custom patterns
- regions, remote/onsite rules
- profile-level keywords
- sources and company/feed identifiers
- scoring weights that must total 100
- filters and schedule

Every config change creates an immutable version snapshot. Every run stores its own config snapshot,
so a result can always be explained and reproduced even after the profile is edited.

## Grounding

Artifacts are structured JSON blocks, and every block must cite context-fact IDs. The audit is
deterministic:

- citations must exist
- cited facts must be verified for “supported”
- numbers in the claim must appear in the cited facts
- claim vocabulary must overlap the cited facts

Unsupported claims set `needs_evidence` and block approval/export. The UI shows citation chips and
a live audit. The LLM is optional; the deterministic drafter quotes facts and passes the same audit.

## Evals and verification

- 71 automated tests across core, LLM, worker, and API.
- Grounding tests cover supported, weak, uncited, unknown-fact, and uncited-number cases.
- Source adapter tests cover normalization, salary parsing, RSS/Atom, HN comments, and SSRF guards.
- Scheduler tests cover cron rolls, timezones, invalid expressions, and due detection.
- PDF rendering is tested for a valid `%PDF` output.
- SQL migrations 0001–0015 parse with PostgreSQL 16’s parser.
- Production dependency audit is clean.

## Tradeoffs

- Posting is manual; no platform API publishing.
- Artifact generation is synchronous rather than queued.
- Content citations are fact-ID validated but not claim-by-claim audited.
- The search preview uses labeled fixtures; live run data comes from adapters.
- No billing checkout; plans are operator-managed.
- The sandbox used for development could not run Docker or complete the Vite production build;
  the live checklist is explicit about the remaining verification gap.

## What I would do next

1. Run the live checklist on a Docker-capable machine and capture screenshots/video.
2. Queue artifact generation and add retries/streaming.
3. Add pg_cron as a scheduler fallback.
4. Add platform publishing APIs behind the existing provider seam.
5. Add route-level performance budgets and visual regression tests in CI.
