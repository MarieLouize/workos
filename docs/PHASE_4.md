# Phase 4 — Ops Hardening, Usage, Audit, Data

**Status:** implemented and typechecked. Live checks require Supabase.

## Shipped

### Plan entitlements and usage

Plans and limits live in `packages/core/src/plans.ts`:

| Plan | Seats | Active profiles | Runs/mo | Generations/mo | Tokens/mo |
|---|---:|---:|---:|---:|---:|
| free | 3 | 2 | 20 | 30 | 200k |
| pro | 10 | 10 | 200 | 300 | 2M |
| team | 50 | 50 | 1,000 | 2,000 | 10M |

Enforcement:

- **Seats** — API checks active members + pending invitations before creating an invite.
- **Runs** — API checks the monthly run count before enqueueing; retries count as runs.
- **Generations** — API checks the monthly generation count before drafting.
- **Tokens** — API blocks generation once the monthly token budget is exhausted.
- **Active profiles** — Postgres trigger enforces the plan limit even on direct PostgREST writes.
- Usage increments are atomic via `increment_usage(...)` (service-role only).
- Periods are UTC calendar months.

UI: Settings → Usage shows plan, seats, runs, generations, tokens, storage, and remaining amounts.

### Members and roles

- Role changes and removals go through the API, not direct table writes.
- Only owners can promote to or manage owners.
- Admins cannot modify owners.
- A Postgres trigger prevents demoting/deactivating the last active owner.
- Owners must transfer ownership before leaving.
- Members may leave on their own; owners cannot self-delete.
- Direct `org_members` role updates and direct invitation inserts are disabled in RLS.
- Member actions write audit entries.

### Teams

- Settings → Teams: create/delete teams, add/remove members.
- Organization-level isolation is unchanged; teams are organizational grouping only.
- Team membership writes remain owner/admin-only.

### Audit viewer

- Settings → Audit for owners/admins.
- Searchable, newest-first, with actor names, action badges, entity IDs, timestamps, and before/after JSON.
- New audited actions:
  - `artifact.generated`, `artifact.updated`, `artifact.approved`, `artifact.exported`
  - `member.role_changed`, `member.removed`, `member.left`
  - `org.exported`
  - existing run/invite events

### Data export, backup, deletion

- `GET /v1/orgs/:orgId/export` returns a JSON bundle of members, teams, context, search config and
  versions, runs, run items, opportunities, applications, artifacts, claims, LLM runs, content,
  usage, and audit history.
- Export is owner/admin only and audited.
- `DELETE /v1/orgs/:orgId` is owner-only and requires the exact slug in the body.
- Deletion removes the org subtree (cascade) and best-effort deletes PDFs under the org’s storage
  prefix. Auth accounts remain.
- Settings → Data provides export, backup guidance, and typed-slug deletion.

### Security boundaries

`0014_security_boundaries.sql` removes direct client policies for:

- `org_members` updates (prevents self-promotion)
- `invitations` writes (seat checks cannot be bypassed)
- `organizations` updates (plan changes are operator-managed)

## API additions

```
GET    /v1/orgs/:orgId/usage
GET    /v1/orgs/:orgId/export
DELETE /v1/orgs/:orgId
PATCH  /v1/orgs/:orgId/members/:userId
DELETE /v1/orgs/:orgId/members/:userId
```

## Migrations

- `0012_usage_and_owner_guard.sql` — atomic usage increments, last-owner trigger, safer member delete
- `0013_profile_limit.sql` — active profile limit trigger
- `0014_security_boundaries.sql` — removes privilege/entitlement bypass policies

## Verification

```bash
npm test --workspace @workos/core
npm test --workspace @workos/llm
npm test --workspace @workos/worker
npm test --workspace @workos/api
npm run typecheck
```

SQL migrations 0001–0014 parse successfully with the PostgreSQL 16 parser.

## Manual checklist (Docker + Supabase)

1. `npm run db:reset`.
2. Create a free workspace; confirm the starter profile counts as 1 of 2 active profiles.
3. Create a second profile, then try a third; expect the trigger error.
4. Invite until 3 seats are used (members + pending); expect `seat_limit`.
5. Run scrapes until the monthly limit; expect `usage_limit`.
6. Generate artifacts until the generation limit; expect `usage_limit`.
7. Change roles as owner; confirm audit entries; try demoting the last owner; expect failure.
8. Try direct `org_members` update/insert from the browser client; expect RLS denial.
9. Create a team, add/remove a member; confirm org access is unchanged.
10. Export the org; inspect the JSON; confirm the export event appears in Audit.
11. Delete a second test org with the exact slug; confirm PDFs are removed and auth login still works.
12. Sign in as a non-owner; confirm delete/export controls are unavailable.

## Intentional limits

- No checkout; plan changes are operator-managed.
- Export is capped at 5,000 rows per table and excludes binary PDFs.
- No automated restore UI; use the JSON export plus Supabase PITR drills.
- Token enforcement is a pre-flight budget check; a single call may overshoot slightly.
- Teams do not scope data.
- Scheduled source runs are still stored but not activated.
- Artifact generation remains synchronous.

## Next: Phase 5

1. Publish module: signals, angle planning, approvals, calendar.
2. Queue and scheduling activation.
3. Cross-loop insights: source yield, artifact lift, content calibration, LLM cost.
4. Demo org, seeded fixtures, and portfolio case study.
