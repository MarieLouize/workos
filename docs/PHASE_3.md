# Phase 3 — Context Import, Grounded Artifacts, Studio

**Status:** implemented and typechecked. Live generation/export needs Supabase; the deterministic path and PDF rendering are tested locally.

## Shipped

### Context import

- Paste a resume, LinkedIn export, or bio into Context.
- Deterministic parser detects sections (Skills, Experience, Projects, Education, Certifications, Summary).
- Splits skill lists, keeps bullets, skips contact lines, dedupes existing facts.
- Preview with checkboxes before saving. Imported facts start **unverified**.
- Manual fact entry remains available; verification stays a human decision.

### LLM provider seam

`packages/llm` now supports:

| Provider | Notes |
|---|---|
| `deterministic` | Zero-key fallback; quotes facts directly |
| `anthropic` | Messages API, token usage, cost estimate |
| `openai` | Chat completions, JSON mode, cost estimate |
| `deepseek` | OpenAI-compatible API |

Configuration: `LLM_PROVIDER`, `LLM_MODEL`, and the matching API key in `.env`.

Behavior:

- Missing key falls back to deterministic instead of failing.
- Provider errors are logged to `llm_runs` and the deterministic draft is still produced.
- Prompt versions are stored on the artifact (`artifact.<kind>.v1`).
- Generation requires JSON with a `factIds` array on every block.

### Grounding pipeline

```
load job + context facts → rank facts → draft (LLM or deterministic)
→ audit every block → persist artifact + claims + llm_run
```

Audit rules in `packages/core/src/grounding.ts`:

- Every block must cite at least one existing fact.
- Cited facts must be verified for `supported`; unverified citations cap at `weak`.
- Numbers in a block must appear in the cited facts.
- Claim vocabulary must overlap the cited facts.
- Any `unsupported` claim sets artifact status to `needs_evidence` and blocks approval/export.

Deterministic fallback:

- Produces fully cited content from the highest-relevance facts.
- Cover letters use a greeting-only summary and grounded blocks.
- Works with no API key, which keeps the demo and tests honest.

### Artifact Studio

Routes:

```
/:orgSlug/studio
/:orgSlug/studio/new
/:orgSlug/studio/:artifactId
```

Features:

- Studio list with status filters and grounding pass-rate stats.
- Generate from a Pipeline job: resume, cover letter, or screening answer.
- Screening answers require the question, which is stored in the artifact.
- Three-pane editor: job/context, structured artifact editor, audit panel.
- Per-block citation chips + fact checkbox picker.
- Live local re-audit while editing.
- Save re-runs the audit and replaces the claim ledger.
- Approve only when no unsupported claims remain and there are no unsaved edits.
- Export PDF only after approval; unsupported claims block export.
- PDF is text-based and ATS-friendly, generated with PDFKit, stored in the `artifacts` bucket, returned as a short-lived signed URL.
- Regenerate creates a new artifact with the previous one as `base_artifact_id`.
- Diff vs base shows added/removed lines.
- Model and prompt version are visible on the artifact.

### API

```
POST  /v1/orgs/:orgId/opportunities/:opportunityId/artifacts
POST  /v1/orgs/:orgId/artifacts/:artifactId/regenerate
PATCH /v1/orgs/:orgId/artifacts/:artifactId
POST  /v1/orgs/:orgId/artifacts/:artifactId/approve
GET   /v1/orgs/:orgId/artifacts/:artifactId/export
GET   /v1/orgs/:orgId/artifacts/:artifactId/diff
```

### Schema and security

- `0010_opportunity_description.sql` stores the normalized listing body so generation does not need `raw`.
- `0011_artifact_write_boundary.sql` removes direct browser writes to `artifacts`.
  Artifact content, claims, approval, and export now go through the API's audit path.
- `llm_runs` records provider, model, prompt version, tokens, cost, latency, status, and grounding trace.

## Verification

```bash
npm test --workspace @workos/core     # 25 tests (config, scoring, dry run, artifact audit, import)
npm test --workspace @workos/llm      # 5 tests (provider fallback, prompts, deterministic artifact)
npm test --workspace @workos/worker   # 12 tests (source adapters)
npm test --workspace @workos/api      # 10 tests (auth guards + PDF rendering)
npm run typecheck
npm run build --workspace @workos/web
npm run build --workspace @workos/api
npm run build --workspace @workos/worker
npm run build --workspace @workos/llm
```

Web initial bundle: ~212KB gzip.

Grounding reference results:

- Deterministic fallback content passes the audit with verified facts (unsupported = 0).
- Uncited numbers are rejected.
- Claims with no citations are rejected.
- Unverified citations are marked weak and do not automatically block export.
- PDF output starts with a valid `%PDF` header.

## Manual checklist (Docker + Supabase)

1. `npm run db:reset` to apply migrations 0010/0011.
2. Import a resume into Context; accept facts; verify several.
3. Generate a resume from a Pipeline job with `LLM_PROVIDER=deterministic`.
4. Confirm every block has a citation; edit a number to an uncited value and watch the block become unsupported.
5. Fix the number or citation; Save; confirm the claim ledger updates.
6. Approve; confirm export is disabled before approval and enabled after.
7. Export PDF; open the signed URL; confirm the layout is readable.
8. Regenerate; confirm a new artifact is created and Diff shows added/removed lines.
9. Set `LLM_PROVIDER=deepseek` (or another) and a key; generate again; confirm `llm_runs.status = succeeded` and cost is recorded.
10. Try writing to `artifacts` directly from a signed-in browser client; expect RLS to deny.
11. Sign in as a second org; confirm it cannot read the first org's artifacts or download URLs.

## Intentional limits

- Generation is synchronous in the API, not queued. Long provider calls rely on client waiting; a worker job is the next step if needed.
- Summary/greeting text is not audited; only section blocks are.
- The editor is structured (blocks/citations), not a rich-text document.
- Weak claims are allowed on export with a warning; only unsupported claims block.
- PDF is single-column ATS only; no template picker.
- Voice retrieval is fact-based; no embeddings/vector search yet.
- Listing text is delimited and treated as data, but no dedicated prompt-injection classifier.

## Next: Phase 4

1. Organization/team settings, roles, audit-log viewer, usage limits.
2. Export/delete flows and backup/restore drill.
3. Billing-ready entitlements without checkout.
4. Better generation queueing and retry for long LLM calls.
5. Then Phase 5: Publish module and cross-loop insights.
