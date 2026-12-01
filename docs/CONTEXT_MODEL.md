# Context Model

WorkOS uses three layers of context. Collect only what changes a match, a generated
sentence, or a published post.

## 1. Identity and constraints

Stored in `career_profiles` (per career profile inside an organization).

| Field | Purpose |
|---|---|
| name, headline, summary | Positioning and artifact headers |
| email, phone, pronouns, location, timezone | Resume/cover-letter headers, scheduling |
| links (LinkedIn/GitHub/portfolio) | Headers, outreach |
| work_authorization | Screening answers, geo eligibility |
| availability, notice_period | Application defaults |
| salary_min, salary_currency | Fit scoring and defaults |
| remote_preference | Matching |
| constraints jsonb | Free-form structural constraints |

Collected in:

- Onboarding step “Identity”
- Settings → Context → Profile
- Settings → Organization → career profile switcher/create

## 2. Evidence

Stored in `context_facts`.

Kinds: `skill`, `experience`, `metric`, `project`, `education`, `preference`,
`constraint`, `voice`.

Each fact has:

- `key`, `value`
- `evidence` and `source_url`
- `verified`, `verified_by`, `verified_at`
- `last_used_at`

Collected in:

- Onboarding resume/LinkedIn/bio import
- Settings → Context → Evidence
  - manual add/edit
  - verify/unverify
  - source URL
  - delete
- Import parser (`packages/core/src/context-import.ts`)

Rules:

- Imported facts start unverified.
- Artifacts require at least one factual fact.
- Unsupported/weak claims are determined by `packages/core/src/grounding.ts`.
- Voice facts are never used as artifact evidence; they are style examples.

## 3. Targeting and publishing

### Search targeting

Stored in `search_profiles.config` and collected in Search Studio:

- directions and keywords
- seniority include/exclude
- regions, remote/onsite rules
- sources
- scoring weights
- salary/freshness filters
- schedule

### Publishing context

Stored in `career_profiles.publishing_context`:

- audience
- positioning/thesis
- pillars
- platforms
- cadence
- guardrails

Collected in Settings → Context → Publishing, along with voice samples
(`context_facts.kind = 'voice'`).

Content drafts use:

- topic or signal
- ranked factual facts
- voice samples
- audience, positioning, pillars, platforms, guardrails

### Application defaults

Stored in `career_profiles.application_defaults`:

- sponsorship
- relocation
- earliest start
- salary expectation
- referral/source
- standard answer notes

Collected in Settings → Context → Applications. Generation does not submit forms
automatically; these are inputs for grounded answers.

## Artifact headers

Generated artifacts carry a `contact` block built from `career_profiles`:

- name, email, phone, location
- links

This is displayed in the artifact editor and printed in PDFs.

## Career profile switcher

The app stores the active career profile per organization in localStorage and syncs
across mounted pages. Switching profiles changes:

- Hunt search profiles
- Pipeline opportunities
- Studio artifacts
- Publish content/signals/facts
- Today counts
- Context editor

Settings → Organization can create additional personal/brand/client profiles.

## Still missing

- Base resume file upload (`context_documents` exists; extraction is paste-only).
- Structured experience records (company/title/dates are currently one text fact).
- Consumption of application defaults by form-answer generation.
- Automatic evidence suggestions from unsupported artifact claims.
- Per-artifact tone/length preferences.
