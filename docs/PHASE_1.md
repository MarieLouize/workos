# Phase 1 — Search Studio & Playground

**Status:** complete and typechecked. Live database run still requires Docker (see Phase 0).

## Shipped

### Editable search profile

`/:orgSlug/hunt/profiles/:profileId` is now a real builder:

- Directions: enable/disable, label, min score, reorder, add/remove, title/body/exclude keyword chips.
- Seniority: include/exclude levels, with custom-pattern support in the schema.
- Locations: remote-only, onsite exclusion, allowed regions, timezone overlap.
- Profile keywords: must / nice / never.
- Sources: add/remove, source type, enable toggle, company/board chips.
- Scoring: six weight sliders with a live total, normalize-to-100, salary floor, currency, freshness.
- Schedule: cron with presets, timezone, max results.
- Name and description.
- Explicit Save with Zod validation, unsaved indicator, Reset, version badge, active/pause.
- Version history: every save snapshots config; load any version back into the editor.

### Live preview (fixtures, no scraping)

- 24 clearly labeled fixture listings in `packages/core/src/fixtures/preview-jobs.ts`.
- Counts: matched, excluded, unclassified, average fit.
- Per-direction match counts and averages.
- Expandable rows show evidence terms, seniority, regions, salary, age, and exclusion reasons.
- Updates instantly as the draft changes; no network or writes.
- "Verify on server" calls the dry-run endpoint and asserts the server result matches the local one.

### Dry-run endpoint

```
POST /v1/orgs/:orgId/search-profiles/:profileId/dry-run
Authorization: Bearer <supabase access token>
X-Org-Id: <org id>

{ "config": <optional draft config>, "limit": 8 }
```

- Loads the stored config when `config` is omitted.
- Uses the same shared `dryRunPreview` as the browser.
- Writes nothing and contacts no source.

### Playground

`/:orgSlug/playground?profile=<id>&title=...&location=...&body=...`

- Paste any listing, select a profile, inspect direction, confidence, evidence, seniority, geo, and the weighted score.
- Presets for common cases, including a senior role and an onsite exclusion.
- Share copies a permalink containing the selected profile and listing.
- Same deterministic core as the builder, worker, and API.

## Verification

```bash
npm test --workspace @workos/core     # 18 tests (classifier, scoring, dedupe, dry run)
npm test --workspace @workos/api      # 5 tests (health, auth, dry-run auth guard)
npm run typecheck --workspace @workos/web
npm run typecheck --workspace @workos/api
npm run build --workspace @workos/web # ~184KB gzip initial
npm run build --workspace @workos/api
```

Manual checklist on a machine with Docker/Supabase:

1. Open a profile, change a direction label/keywords, confirm live preview counts update.
2. Set weights to a total other than 100; Save is disabled and the issue path is shown.
3. Normalize weights; Save; confirm a new version appears in history.
4. Load the previous version; confirm the editor becomes dirty and Save creates a new version.
5. Click "Verify on server"; server and local matched counts must agree.
6. Open Playground from the profile, change the listing, share the URL, reopen it in a new tab.
7. Pause/activate the profile and confirm the list and header update.

## Intentional limits

- Preview uses fixtures; real scraped runs are Phase 2.
- Run diff (new/removed/changed jobs between runs) needs persisted runs, so it lands with Phase 2.
- Version history loads snapshots into the editor; it does not restore automatically.
- Field-level errors are currently surfaced as a path list plus weight/total signals. Inline per-field error text is a polish item.
- Viewer role can read but not save; RLS and the API enforce this as well.

## Next: Phase 2

1. Source adapters behind the existing seam (Greenhouse, Lever, Ashby, RSS, HN).
2. Worker run pipeline with a frozen config snapshot.
3. Deduplication, scoring persistence, run progress via Realtime, cancel/retry.
4. Pipeline kanban and source-health panel.
5. Run diff between snapshots.
