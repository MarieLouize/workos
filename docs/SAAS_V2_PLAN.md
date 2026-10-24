# WorkOS v2 — SaaS Career OS
## Planning & Decision Record

**Status:** planning (no implementation yet)
**Working title:** WorkOS (rename later)
**Product:** one multi-tenant SaaS app combining job search (Hunt) and social/content operations (Publish) on a shared, evidence-backed career context.
**Stack:** Supabase (Postgres, Auth, Storage, Realtime) + React/TypeScript frontend + Node orchestration API/worker.
**Date:** 2026-10-21
**Supersedes:** the split `workos` + `cadence` architecture for new work.

---

## 1. Decisions locked

| # | Decision | Choice | Consequence |
|---|---|---|---|
| D1 | Product shape | **One app**, two modules (Hunt, Publish) | Shared context, one shell, one billing/team model |
| D2 | Tenancy | **Multi-tenant, real accounts + teams** | `org_id` on every row, RLS everywhere, invites, roles |
| D3 | Data | **Supabase Postgres** | RLS, Realtime, Storage, generated TS types |
| D4 | Frontend | **React + TypeScript (Vite)** | Reuse Cadence's `web/` patterns and design system |
| D5 | Backend | **Node API + worker** | Scraping, LLM, scheduling, privileged writes |
| D6 | Auth | **Supabase Auth** | Email magic link + OAuth; JWT verified by API |
| D7 | Config | **Database-backed, versioned, frozen per run** | No hardcoded directions/seniority/scoring |
| D8 | LLM | **Grounded pipeline** (retrieve → draft → audit → revise) | Every claim cites a context fact; no fabrication |
| D9 | Storage | Supabase Storage (artifacts) + Postgres metadata | Signed URLs, org-scoped policies |
| D10 | Deploy target | Supabase (managed) + Node on Fly.io/Render; local on Termux | Same code paths locally and hosted |

**Non-goals for v1:** auto-submitting applications, auto-publishing to platform APIs, full CRM, native mobile app, AI agents acting without human approval.

---

## 2. Product thesis

Both modules run the same loop:

```
CONTEXT → DISCOVER → DECIDE → GENERATE → ACT → MEASURE → LEARN
```

- **Context** — who the user is, what they can prove, what they want, where they can work.
- **Hunt** — discover jobs, classify them against configurable directions, score fit, produce application artifacts.
- **Publish** — discover signals, choose angles, draft posts, approve, measure, calibrate.
- **Today** — one queue of decisions across both modules.

The portfolio claim: *a configurable discovery engine + grounded LLM generation, with real multi-tenant isolation.*

---

## 3. Architecture

### 3.1 System diagram

```
┌──────────────────────────────────────────────────────────────┐
│ React SPA (Vite, TS)                                         │
│  Supabase JS (reads/writes under RLS)                        │
│  Node API client (orchestration, artifacts, runs)            │
└───────────────┬──────────────────────────────┬───────────────┘
                │                              │
      Supabase Auth/JWT                HTTPS + Bearer JWT
                │                              │
┌───────────────▼──────────────┐   ┌───────────▼───────────────┐
│ Supabase                     │   │ Node API (Fastify/Express) │
│  Postgres + RLS              │◄──┤  - verifies JWT            │
│  Storage (artifacts)         │   │  - resolves org + role     │
│  Realtime (run progress)     │   │  - enqueues jobs           │
│  pg_cron (schedules)         │   │  - calls LLM providers     │
└───────────────▲──────────────┘   └───────────┬───────────────┘
                │                              │
                │        ┌─────────────────────▼───────────────┐
                └────────┤ Worker (same repo, separate process) │
                         │  - scrape sources                    │
                         │  - normalize/classify/score/dedupe   │
                         │  - generate + audit artifacts        │
                         │  - usage metering                    │
                         └──────────────────────────────────────┘
```

### 3.2 Write-path boundary

Use Supabase directly only for **simple, RLS-safe CRUD**. Use the Node API for anything that is:

- long-running (scrape, generation, export),
- privileged (service role, cross-org, billing),
- audited (approvals, config activation, invites),
- or needs deterministic validation beyond RLS.

This avoids the common failure mode of putting business logic in a dozen RLS policies while keeping the client fast.

### 3.3 Repo layout (new monorepo)

```
workos/
  apps/
    web/                 React + TS + Vite
    api/                 Node orchestration API
    worker/              scrape + generation worker
  packages/
    core/                Zod schemas, classifier, scoring, dedupe (isomorphic)
    llm/                 provider seam, prompts, grounding/audit
    db/                  generated Supabase types + query helpers
    config/              eslint, tsconfig, tailwind preset
  supabase/
    migrations/          SQL migrations
    seed.sql             global presets (not demo data)
    functions/           optional edge functions (invites, webhooks)
  docs/
  scripts/               backfills, imports, eval fixtures
```

`packages/core` must run in both browser and Node. That gives the **Classification Playground** instant feedback client-side and guarantees server runs use identical logic.

---

## 4. Multi-tenancy and authorization

### 4.1 Entity model

- **Organization** = tenant (billing, data isolation, seats).
- **Team** = optional grouping inside an org (e.g., "Job Hunt", "Content", "Client Acme").
- **Membership** = user ↔ org, with role.
- **Career profile** = the subject (candidate/brand) inside an org; multiple per org. All jobs, artifacts, and posts attach to a career profile.
- **Client** = optional first-class record for agencies later; v1 can treat `career_profile` as the client boundary.

```
auth.users ──< org_members >── organizations ──< teams
                                   │
                                   ├──< career_profiles ──< search_profiles
                                   │        │
                                   │        ├──< context_facts
                                   │        ├──< opportunities ──< applications
                                   │        └──< artifacts ──< artifact_claims
                                   ├──< posts ──< post_metrics
                                   ├──< audit_log
                                   └──< usage_counters
```

### 4.2 Roles

| Role | Capability |
|---|---|
| `owner` | everything, billing, delete org, transfer ownership |
| `admin` | manage members, config, runs, artifacts; no billing/delete |
| `member` | create/edit own profiles, runs, artifacts; approve own work |
| `viewer` | read-only; no exports of PII by default |

Invitations: `invitations(org_id, email, role, token_hash, expires_at, invited_by)`. Accept via magic link or in-app code. Seat limits enforced in API + DB trigger.

### 4.3 RLS pattern

Every tenant table carries `org_id uuid not null`. Helpers (security definer, stable) avoid recursive policies:

```sql
create or replace function public.is_org_member(target_org uuid)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.org_members m
    where m.org_id = target_org
      and m.user_id = auth.uid()
      and m.status = 'active'
  );
$$;

create or replace function public.has_org_role(target_org uuid, roles text[])
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.org_members m
    where m.org_id = target_org
      and m.user_id = auth.uid()
      and m.status = 'active'
      and m.role = any(roles)
  );
$$;
```

Per-table policy:

```sql
alter table public.search_profiles enable row level security;

create policy "members read search profiles"
  on public.search_profiles for select
  using (public.is_org_member(org_id));

create policy "admins and members write search profiles"
  on public.search_profiles for all
  using (public.has_org_role(org_id, array['owner','admin','member']))
  with check (public.has_org_role(org_id, array['owner','admin','member']));
```

Rules:

- **Never** trust an `org_id` from the client for privileged writes; API resolves the active org from membership, not from the body.
- Do **not** put `org_id` in the JWT as the sole authorization source (stale after role changes). JWT proves identity; membership proves access.
- Service role is **server-only**; never in the SPA bundle. API must verify the user JWT (`supabase.auth.getUser(token)`) before using service role.
- Storage policies mirror tenant paths:

```sql
-- bucket: artifacts
-- path: <org_id>/<career_profile_id>/<artifact_id>.<ext>
create policy "org members read artifacts"
  on storage.objects for select
  using (
    bucket_id = 'artifacts'
    and public.is_org_member((storage.foldername(name))[1]::uuid)
  );
```

- RLS tests are mandatory: a second seeded org's user must get zero rows from every tenant table. Add a `test/rls` suite that runs against local Supabase.

### 4.4 Audit

`audit_log(org_id, actor_id, action, entity_type, entity_id, before, after, ip, created_at)` for:
config activation, run start/cancel, artifact approval/export, member invite/role change, billing changes. Written by API only.

---

## 5. Data model

All tables: `id uuid default gen_random_uuid()`, `org_id`, `created_at`, `updated_at`. Timestamps `timestamptz`.

### 5.1 Identity and tenancy

```sql
profiles            (id=auth.uid, full_name, avatar_url, timezone, locale)
organizations       (id, name, slug unique, plan, created_by, settings jsonb)
org_members         (org_id, user_id, role, status, invited_by, joined_at,
                     unique (org_id, user_id))
teams               (org_id, name, description)
team_members        (team_id, user_id, role)
invitations         (org_id, email, role, token_hash, expires_at, invited_by, accepted_at)
```

### 5.2 Career context

```sql
career_profiles     (org_id, name, kind ['personal','brand','client'],
                     headline, location, timezone, work_authorization,
                     constraints jsonb, is_shared bool, owner_user_id)

context_facts       (org_id, career_profile_id, kind
                       ['skill','experience','metric','constraint','voice',
                        'preference','education','project'],
                     key, value jsonb, evidence text, source_url,
                     proof_id, verified bool, verified_by, last_used_at)

context_documents   (org_id, career_profile_id, kind ['resume','bio','linkedin',
                       'voice_sample','proof'], storage_path, extracted jsonb)
```

`context_facts` is the grounding source of truth. It is structured, not free prose. Artifacts cite `context_facts.id`.

### 5.3 Hunt configuration

```sql
search_profiles     (org_id, career_profile_id, name, description,
                     config jsonb, version int, active bool,
                     created_by, last_run_at)

search_profile_versions
                    (org_id, search_profile_id, version, config jsonb,
                     created_by, created_at)

direction_presets   (org_id nullable, key, label, config jsonb, is_system bool)
                    -- org_id null = global defaults; org rows = team-customized

target_companies    (org_id, name, ats_type, board_slug, active, last_scraped_at)
```

`config` is validated by `packages/core/src/schemas/search-profile.ts`:

```ts
{
  directions: {
    key: string; label: string; enabled: boolean;
    titleKeywords: string[];      // weighted 3
    bodyKeywords: string[];       // weighted 1
    excludeKeywords: string[];    // hard reject
    minScore: number;
  }[];
  seniority: {
    include: ('intern'|'entry'|'junior'|'mid'|'senior'|'lead'|'principal'|'director')[];
    exclude: string[];
    customPatterns: { pattern: string; level: string }[];
  };
  locations: {
    remoteOnly: boolean;
    regions: ('worldwide'|'emea'|'africa'|'americas'|'apac')[];
    excludeOnsite: boolean;
    timezoneOverlapHours: number;
  };
  keywords: { must: string[]; nice: string[]; exclude: string[] };
  sources: { type: string; companies?: string[]; enabled: boolean; config?: object }[];
  scoring: { title: number; skills: number; seniority: number; geo: number;
             salary: number; recency: number };   // sums to 100
  filters: { minSalary?: number; currency?: string; maxAgeDays?: number };
  schedule: { cron: string; timezone: string; maxResults: number };
}
```

### 5.4 Hunt execution and results

```sql
scrape_runs         (org_id, search_profile_id, config_snapshot jsonb,
                     trigger ['manual','schedule','retry'],
                     status ['queued','running','completed','failed','cancelled'],
                     stats jsonb, error text, started_by, started_at, finished_at)

opportunities       (org_id, career_profile_id, scrape_run_id,
                     source, external_id, url, title, company,
                     location, geo_eligibility, salary, seniority,
                     direction, direction_confidence numeric,
                     explanation jsonb, fit_score int, fit_rationale text,
                     status ['new','shortlisted','rejected','applied','archived'],
                     dedupe_hash text, raw jsonb, date_posted,
                     unique (org_id, career_profile_id, dedupe_hash))

applications        (org_id, opportunity_id, stage, owner_user_id,
                     applied_at, next_action_at, notes, outcome,
                     unique (org_id, opportunity_id, owner_user_id))
```

`explanation` stores evidence chips:

```json
{
  "direction": "customer_success",
  "confidence": 0.82,
  "evidence": [{"field":"title","term":"customer success","weight":3}],
  "rejectedBy": [],
  "scoreBreakdown": {"title":28,"skills":19,"seniority":12,"geo":20,"salary":0,"recency":4}
}
```

### 5.5 Artifacts and LLM

```sql
artifacts           (org_id, career_profile_id, opportunity_id nullable,
                     kind ['resume','cover_letter','form_answer','outreach',
                           'content_draft','content_angle'],
                     status ['draft','needs_evidence','approved','exported'],
                     title, content jsonb, content_markdown text,
                     storage_path, model, prompt_version,
                     base_artifact_id, created_by, approved_by, approved_at)

artifact_claims     (org_id, artifact_id, claim_text, fact_id nullable,
                     support ['supported','weak','unsupported'],
                     audit_note text)

llm_runs            (org_id, task, provider, model, prompt_version,
                     input_tokens, output_tokens, cost_usd, latency_ms,
                     status, error, trace jsonb, created_by)
```

### 5.6 Publish module

```sql
signals             (org_id, career_profile_id, source, url, title, body,
                     captured_at, status)
content_pieces      (org_id, career_profile_id, signal_id, format, platform,
                     body, status ['idea','draft','needs_review','approved',
                                  'scheduled','posted','measured','rejected'],
                     scheduled_for, posted_url, posted_at,
                     expectation jsonb, decision_id)
post_metrics        (org_id, content_piece_id, metric, value, captured_at)
```

### 5.7 Platform tables

```sql
jobs                (id, org_id, type, payload jsonb, status, attempts,
                     run_after, locked_by, locked_at, last_error)
audit_log           (org_id, actor_id, action, entity_type, entity_id,
                     before jsonb, after jsonb, created_at)
usage_counters      (org_id, period_start, scrapes, generations, tokens,
                     storage_bytes, unique (org_id, period_start))
notifications       (org_id, user_id, kind, payload, read_at)
```

**Worker queue:** `jobs` table with `select ... for update skip locked` is enough for v1; upgrade to `pgmq` if throughput demands. Enqueue schedules from `pg_cron` by inserting a `jobs` row per due `search_profile`.

**Dedupe:** `dedupe_hash = sha256(normalized_company + normalized_title + normalized_location)`, enforced per `(org_id, career_profile_id)`. Update the existing row on re-scrape instead of duplicating.

---

## 6. Config engine (no hardcoded taxonomy)

### 6.1 Lifecycle

1. Create/edit in **Search Studio** (`config jsonb`, Zod-validated in shared package).
2. Save appends `search_profile_versions`; bump `version`.
3. Scrape enqueues with an immutable `config_snapshot`.
4. Run uses **only** the snapshot; never reads the live profile mid-run.
5. Results store `explanation` for every job.
6. Runs can be diffed: new/removed/changed jobs between two snapshots.

### 6.2 Classification algorithm (deterministic first)

```
for each direction (in configured order):
  titleScore  = sum(3 for each titleKeyword in title)
  bodyScore   = sum(1 for each bodyKeyword in body)
  if any excludeKeyword matches title/body -> skip
  score = titleScore + bodyScore
choose highest score where score >= minScore
confidence = score / (score + 2)          // saturating, explainable
explanation = matched terms + rejected directions
```

Rules:

- Title wins ties over body.
- `excludeKeywords` are hard rejects and are surfaced in the UI ("rejected by: 'quota'").
- If nothing matches: `direction = null`, status `unclassified` — never silently guess.
- Optional LLM assist is **advisory only**; it can suggest a direction but never overrides hard excludes. Store both.

### 6.3 Seniority

Seniority is a **configured level**, not a substring in a hardcoded array:

- title pattern table (per org override): `principal|staff|lead|senior|sr\.?|mid|junior|jr\.?|entry|intern|graduate`
- include/exclude levels in config
- unknown titles are `unspecified`, not assumed entry-level
- `customPatterns` let a team add "Associate" → entry, etc.

### 6.4 Scoring

Score = weighted sum of normalized sub-scores, using the profile's weights (sum 100):

| Component | Source |
|---|---|
| Title | direction + title similarity to target roles |
| Skills | overlap with verified `context_facts` skills |
| Seniority | included/excluded/unspecified |
| Geo | constraints vs listing geo classification |
| Salary | min salary vs extracted/estimated |
| Recency | date_posted age |

The Nigeria/WAT/EMEA logic currently in `server/services/scoring.js` becomes **profile constraints**, not code:

```json
{ "baseCountry": "NG", "timezone": "Africa/Lagos",
  "authorizedRegions": ["worldwide","emea","africa"],
  "avoid": ["us-only","onsite"] }
```

LLM fit rationale is optional; the deterministic score is always available and reproducible. Show both, and label the model.

---

## 7. Scraper and worker design

### 7.1 Source adapter seam

```ts
interface SourceAdapter {
  type: string;
  validate(config: unknown): ZodResult;
  fetch(query: SearchConfig, ctx: RunContext): AsyncIterable<RawJob>;
}
```

Adapters: Greenhouse, Lever, Ashby, Workable, RSS, Hacker News "Who is hiring", URL paste, email alerts. Each returns raw records; the core owns normalization, classification, scoring, and dedupe.

### 7.2 Run lifecycle

```
queued → running → completed | failed | cancelled
```

- Worker claims job with `for update skip locked`, sets `locked_by`.
- Heartbeats update `scrape_runs.stats` so Realtime shows progress.
- Per-source isolation: one failing adapter does not fail the run.
- Retries: 3 with backoff; permanent failures recorded per source.
- Cancel: set status; worker checks between pages.
- Every run records counts: fetched, normalized, rejected-by-rule, deduped, inserted, updated, errors.

### 7.3 Safety

- **SSRF:** URL scraping is allowlist/denylist + DNS/IP checks; no internal ranges.
- **Robots/ToS:** respect `robots.txt`, per-host rate limits, identify UA, backoff on 429.
- **Untrusted content:** job descriptions are data, never instructions to the LLM; strip HTML, cap length, delimit in prompts.
- **PII:** emails/phones in scraped text are redacted before storage unless the user explicitly saves them.
- **Cost caps:** per-org daily scrape and generation limits in `usage_counters`, enforced before enqueue.

---

## 8. LLM and artifact pipeline

### 8.1 Provider seam

```ts
interface LlmProvider {
  name: string;
  complete(req: { system: string; messages: Message[]; schema?: ZodSchema;
                  maxTokens: number }): Promise<LlmResult>;
}
```

Adapters: Anthropic, OpenAI, DeepSeek, plus a deterministic template fallback. Config per org with a server-side default. Never send keys to the client.

### 8.2 Grounded generation

```
build context bundle
   ↓
draft (structured JSON)
   ↓
extract claims
   ↓
verify each claim against context_facts / evidence
   ↓
if unsupported: revise once, then mark needs_evidence
   ↓
persist artifact + claims + llm_run trace
```

- Prompts are versioned files (`packages/llm/prompts/<task>.<version>.md`) and the version is stored on the artifact.
- Context bundle includes only facts relevant to the task (skills matching the job, relevant experience, voice samples for content).
- Claim verification: deterministic matching first (numbers, employers, dates, skills); LLM judge for paraphrase; unsupported claims are never silently exported.
- UI shows inline citation chips; clicking opens the source fact. `needs_evidence` artifacts block PDF export until resolved or explicitly waived (waiver is audited).
- Deterministic fallback produces a safe, template-based artifact when the provider fails.

### 8.3 Artifact types

| Kind | Inputs | Guardrail |
|---|---|---|
| Resume | base resume, context facts, listing | only facts in context; no invented metrics |
| Cover letter | listing, positioning, 2–3 proof facts | no company claims not in listing |
| Form answer | question, listing, context | grounded; flag questions needing human judgment |
| Outreach | person/company context, goal | no fake familiarity; length caps |
| Content draft | angle, voice samples, proof | voice audit + anti-slop pass |
| Fit rationale | listing + scoring breakdown | must reference computed numbers |

### 8.4 Observability and evals

- `llm_runs` stores provider, model, prompt version, tokens, cost, latency, trace.
- Insights page shows cost per artifact and per hire/post.
- Eval suite in `evals/`: fixture jobs + expected classifications; artifact assertions (claims supported, required facts present); a small LLM-judge rubric. Run in CI and on prompt change.
- Prompt changes require an eval delta in the PR.

---

## 9. API surface

### 9.1 Client → Supabase (RLS)

- read/write `career_profiles`, `context_facts`, `search_profiles`, `direction_presets`, `teams`, `org_members` (read), `notifications`.
- read `opportunities`, `applications`, `artifacts`, `content_pieces` (with Realtime subscriptions).
- uploads: signed upload URL requested from API; direct download via signed URL.

### 9.2 Client → Node API

```
POST   /v1/orgs/:orgId/search-profiles/:id/dry-run
POST   /v1/orgs/:orgId/search-profiles/:id/run
POST   /v1/orgs/:orgId/runs/:runId/cancel
GET    /v1/orgs/:orgId/runs/:runId

POST   /v1/orgs/:orgId/classify            # playground, no persistence
POST   /v1/orgs/:orgId/opportunities/:id/score
POST   /v1/orgs/:orgId/opportunities/:id/artifacts
POST   /v1/orgs/:orgId/artifacts/:id/regenerate
POST   /v1/orgs/:orgId/artifacts/:id/approve
GET    /v1/orgs/:orgId/artifacts/:id/export?format=pdf

POST   /v1/orgs/:orgId/invitations
POST   /v1/orgs/:orgId/invitations/:id/revoke
PATCH  /v1/orgs/:orgId/members/:userId

POST   /v1/orgs/:orgId/content/draft
POST   /v1/orgs/:orgId/content/:id/approve
```

Conventions:

- `Authorization: Bearer <supabase access token>`; API verifies with `supabase.auth.getUser`.
- `X-Org-Id` header must match a membership; never trust body `org_id`.
- **Idempotency-Key** on run/generate endpoints; `llm_runs` and `scrape_runs` dedupe on it.
- Errors: `{ code, message, issues? }`; Zod issue arrays for forms.
- Pagination: cursor (`created_at,id`), page size max 100.
- Rate limits per user + per org.
- OpenAPI spec generated from Zod, or tRPC if the team prefers a single TS contract. Recommendation: **typed REST + Zod** for portability and a cleaner portfolio artifact.

---

## 10. Frontend plan

### 10.1 Stack

React 18+, TypeScript, Vite, React Router, TanStack Query, Zustand (UI state), Radix UI, Tailwind + CSS variables + CVA, React Hook Form + Zod, Recharts (lazy), cmdk, date-fns, `@supabase/supabase-js`, generated DB types.

Reuse Cadence's `web/` primitives, gallery, and `docs/UI-PLAN.md` acceptance patterns. Do not carry over the old GitHub-dark theme; build a token-driven light-default theme with dark mode.

### 10.2 Information architecture

```
/:orgSlug/today
/:orgSlug/hunt
  /search-profiles
  /search-profiles/:id          Search Studio (builder + playground)
  /playground                   standalone classifier test bench
  /pipeline
  /opportunities/:id
/:orgSlug/studio
  /artifacts
  /artifacts/:id                Artifact Studio
/:orgSlug/publish
  /calendar
  /queue
  /ideas
/:orgSlug/insights
/:orgSlug/settings
  /organization
  /members
  /teams
  /context                     career profile + context facts
  /sources
  /integrations
/onboarding
/invite/:token
```

Nav: `Today · Hunt · Studio · Publish · Insights · Settings`. Org switcher + career-profile switcher in the top bar. Command palette `⌘K`.

### 10.3 Key screens

**Today**
- Needs you: new high-fit jobs, approvals, overdue follow-ups, content awaiting review.
- Each item has a primary action, why-it-matters, and expected outcome.
- Empty state: "Run your first search" → Search Studio.

**Search Studio (hero)**
- Left: accordion sections for Directions, Seniority, Locations, Sources, Keywords, Scoring, Schedule.
- Right: live preview — count, 3 sample cards, "why matched" chips, estimate warning.
- Footer: `Dry run` (no writes) and `Save & schedule`.
- Direction editor: drag to reorder, keyword chips, include/exclude, icon/color, "test a title" box.
- Score sliders must total 100 with a visible remainder indicator.
- Version history drawer with diff and restore.

**Classification Playground**
- Paste a title + description → direction, confidence, evidence, rejected-by, seniority, geo classification.
- Toggle between configured profiles to compare results.
- Shareable permalink for the portfolio demo.

**Pipeline**
- Kanban: New → Shortlisted → Applied → Interview → Offer/Rejected.
- Card: fit score, direction, seniority, geo flag, age; quick actions.
- Bulk shortlist/reject with undo.
- Fit drawer: score breakdown, deterministic rationale, optional LLM rationale labeled as such.

**Artifact Studio**
- Three panes: listing/inputs (left), generated artifact (center, editable), evidence/citations + audit (right).
- Inline citation chips; unsupported claims highlighted with "add evidence" / "remove claim".
- Actions: regenerate section, compare to base, ATS check, approve, export PDF, mark applied.
- Generation trace: provider, model, prompt version, cost, latency.

**Publish**
- Cadence-style Today/Calendar/Queue with approval, scheduling, and measurement.
- Content detail shows angle, expectation, voice audit, and the proof facts used.

**Insights**
- Source yield, matches per direction, response/interview rate by direction and artifact version, content hit rate, LLM cost/quality.
- Every chart has a no-data state; no vanity charts without a decision attached.

**Settings**
- Org, members/invites, teams, context facts, sources, integrations, usage/limits, audit log.

### 10.4 UX rules

- Every page ends in a next action; no dead ends.
- Destructive actions require explicit confirmation; rejections require a reason.
- Optimistic updates only where rollback is safe (stage changes, approvals).
- Skeletons on first load, never blank pages on refetch.
- Mobile: bottom nav, drawers become sheets, 44px targets, test 360/390/768.
- Accessibility: keyboard paths, focus trap/restore, aria-live for run/generation status, reduced motion, contrast.
- Never show raw JSON; explainability is rendered as chips/bars.

### 10.5 Component inventory

`AppShell`, `OrgSwitcher`, `ProfileSwitcher`, `PageHeader`, `SectionHeader`, `Button`, `IconButton`, `Badge`, `StatusPill`, `Card`, `Input`, `Textarea`, `Select`, `Combobox`, `Switch`, `RadioGroup`, `SegmentedControl`, `Tabs`, `Dialog`, `Drawer`, `Sheet`, `Toast`, `EmptyState`, `Skeleton`, `InlineAlert`, `DataTable`, `Timeline`, `Stat`, `Progress`, `CommandPalette`, `ConfirmDialog`, `SchemaForm`, plus domain: `DirectionEditor`, `KeywordChips`, `ScoreWeights`, `LiveMatchPreview`, `EvidenceChips`, `RunProgress`, `JobCard`, `FitBreakdown`, `ArtifactEditor`, `ClaimHighlighter`, `SourceHealth`, `InviteMemberDialog`.

Dev-only `/dev/components` gallery with every variant/state.

---

## 11. Security, privacy, and operations

- **Secrets:** Supabase service key and LLM keys only in API/worker env. CI secret scanning; no `.env` commits.
- **RLS tests** as a release gate; a cross-org access test suite is non-negotiable.
- **Tenant isolation in storage** via path prefix + policies; signed URLs expire in minutes.
- **Audit** all privileged actions.
- **Data export/delete:** per-org and per-user export; delete cascades with a 30-day soft-delete window.
- **Backups:** Supabase PITR (paid) or nightly `pg_dump`; document restore drill.
- **Usage limits:** per-org monthly scrape runs, generations, tokens; hard stop with a clear upgrade path.
- **Abuse:** URL scraping SSRF controls; prompt-injection defenses; rate limits; no user-supplied JS execution.
- **Observability:** structured logs with `org_id`, `run_id`, `llm_run_id`; error tracking (Sentry); uptime check on API and worker heartbeat.

---

## 12. Testing and quality gates

| Layer | Tool | Coverage |
|---|---|---|
| Core unit | Vitest | classifier, seniority, scoring, dedupe, config Zod |
| API | Vitest + Supertest | auth, org resolution, idempotency, run lifecycle |
| RLS | pgTAP or Vitest against local Supabase | cross-org denial on every table |
| Worker | Vitest + fixture sources | retries, partial failure, cancel |
| LLM | fixture provider + eval suite | claim support, fallback, prompt regression |
| Web | Vitest + Testing Library + MSW | Studio validation, playground, artifact claims, empty states |
| E2E | Playwright | onboarding → search → run → artifact → approve; invite flow; cross-org denial |
| A11y | axe | every route and dialog |

Definition of done for any feature: loading/empty/error/success states, RLS policy + test, usage metering if billable, audit entry if privileged, and mobile check.

---

## 13. Phased roadmap

Estimates are focused solo days; each phase ships a usable slice.

### Phase 0 — Foundation (4–6 days)
- Monorepo scaffold (`apps/web`, `apps/api`, `apps/worker`, `packages/*`).
- Supabase project + local CLI; migrations for tenancy, profiles, config, runs, jobs, audit, usage.
- Auth (magic link + OAuth), org creation, invites, roles.
- RLS helpers + policies + cross-org test suite.
- CI: typecheck, lint, unit, RLS, build. `.env.example`.
- App shell, tokens, design system port from Cadence, component gallery.

**Exit:** two users in two orgs can sign in; neither can see the other's data; tests prove it.

### Phase 1 — Search Studio + classifier (6–8 days)
- `packages/core`: config schema, classifier, seniority, scoring, explanation, dedupe.
- Search profile CRUD + versioning; direction presets.
- Search Studio UI + live preview + test-a-title + score weights.
- Dry-run endpoint against cached fixtures (no live scraping yet).
- Playground permalink.
- Unit + component tests.

**Exit:** a user builds a profile from scratch and sees explainable sample matches. This is the portfolio demo.

### Phase 2 — Scraping, runs, pipeline (7–10 days)
- Source adapters (Greenhouse, Lever, Ashby, RSS, HN) behind the seam.
- Worker queue, run lifecycle, progress via Realtime, cancel, retries.
- Dedupe, persistence, source health, run diff.
- Pipeline kanban, fit drawer, bulk actions.
- Safety controls (SSRF, robots, rate limits, cost caps).

**Exit:** scheduled runs produce deduped, explained opportunities; a failed source does not fail the run.

### Phase 3 — Context + grounded artifacts (8–12 days)
- Career profile + context facts editor; import resume/LinkedIn; proof links.
- LLM provider seam, prompt versions, `llm_runs`, deterministic fallback.
- Resume + cover letter + form answer generation.
- Claim extraction/verification, citation chips, `needs_evidence` gate.
- Artifact Studio, diff vs base, PDF export, approve.
- Eval suite + fixtures.

**Exit:** generated artifacts cite facts; unsupported claims are visible and block export; evals pass.

### Phase 4 — Teams, settings, operations (5–7 days)
- Member/role management, invite flow, seat limits, audit viewer.
- Usage counters and limits; org settings.
- Team grouping; notifications.
- Export/delete flows; backup/restore drill.

**Exit:** an owner can invite, change roles, see audit and usage, and enforce limits.

### Phase 5 — Publish module + insights (6–8 days)
- Port Cadence's signals, planner, approvals, calendar, metrics.
- Unified Today across Hunt and Publish.
- Insights: source yield, conversion by direction/artifact, content hit rate, LLM cost.
- Calibration loop (expectation vs outcome) for content.

**Exit:** one Today queue drives both loops; insights explain what worked.

### Phase 6 — Portfolio hardening (4–6 days)
- Seed a demo org (clearly labeled demo data) + demo account.
- E2E critical paths, axe, mobile passes, bundle budget.
- Architecture diagram, RLS/security note, grounding eval results.
- Case study + 2–3 minute walkthrough + screenshots.
- Deploy API/worker; set up monitoring and backups.

**Total:** roughly 40–57 focused days.

---

## 14. Migration from current repos

1. Export SQLite persona, directions, target companies, and opportunities to JSON (`scripts/import-legacy.ts`).
2. Map the four hardcoded directions to seeded `direction_presets`; import existing `job_direction` values.
3. Convert `candidate_persona` rows into `context_facts` with `verified = true` only where a proof exists.
4. Bring resumes/proofs into Supabase Storage under a demo org.
5. Keep the old repos read-only as historical proof; do not run dual writes.

Reusable code: classifier/scoring logic (rewritten as pure functions), PDF template, persona extraction, Cadence's provider seam, Today/approval patterns, design tokens.

---

## 15. Portfolio packaging

What a reviewer should see in 5 minutes:

1. **Live demo** with a disposable demo org and a "Reset demo" action.
2. **The Search Studio** — configure directions/seniority, dry-run, explainability. This is the differentiator.
3. **Grounded artifact** — generate a resume/cover letter, show citations and a blocked unsupported claim.
4. **Tenant proof** — sign in as a second org and show isolation (or a short recorded clip).
5. **Ops proof** — run progress, source health, LLM cost per artifact, eval scoreboard.

Case study sections: problem, product decisions, architecture, multi-tenant security (RLS + tests), grounding pipeline, evals, tradeoffs, what I'd do next.

Metrics to report honestly: classification precision on a labeled fixture set, % artifacts with zero unsupported claims, source success rate, p95 run duration, cost per artifact, response/interview rate on demo data (label as simulated if it is).

---

## 16. Risks and mitigations

| Risk | Mitigation |
|---|---|
| RLS leak across tenants | `org_id` everywhere, helper functions, automated cross-org suite, API never trusts body org |
| Scraping fragility / anti-bot | adapter seam, per-source isolation, retries, health page, manual URL fallback |
| Legal/ToS of scraping | prefer public ATS APIs/RSS, respect robots, rate limits, document sources |
| LLM fabrication | structured facts, claim ledger, deterministic checks, export gate |
| Prompt injection from listings | treat as untrusted data, delimit, strip instructions, no tool access in draft step |
| Cost creep | per-org quotas, cheap model for classification assist, deterministic default |
| Supabase lock-in | standard Postgres, storage behind an interface, no vendor logic in `core` |
| Scope creep | ship Phase 1 as the demo; Publish is additive, not a prerequisite |
| Termux build limits | keep worker/API separable; heavy jobs run on host; SPA bundle budget 250KB gzip |

---

## 17. Open questions

1. Product name and domain (WorkOS collides with an existing company).
2. Billing in v1 (Stripe) or structure-only? Recommendation: structure-only, no checkout.
3. Do teams need per-team data scoping, or is the org the only isolation boundary? Recommendation: org-only for v1; teams are organizational.
4. Agencies: is a `client` a `career_profile` in v1, or a separate entity? Recommendation: `career_profile` with `kind='client'`.
5. Default LLM provider and budget; which model for drafting vs judging.
6. Do we keep the interview simulator in v1? Recommendation: defer to Phase 5+.
7. Email sending for invites/notifications: Supabase Auth emails vs Resend. Recommendation: Supabase for auth, Resend for product email.

---

*Planning recorded 2026-10-21. No implementation yet. Next: Phase 0 schema + RLS scaffold.*
