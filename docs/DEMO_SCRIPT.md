# 3-Minute Demo Script

**Setup:** `npm run db:demo`, then sign in with the printed demo credentials.

## 0:00 — Today
- Show the workspace, plan/role, and cross-module surface.
- Point out that one context graph feeds both job search and publishing.

## 0:20 — Search Studio
- Open Hunt → “Remote ops — demo”.
- Change a direction label or keyword; the **live preview** counts update.
- Point out: directions, seniority, regions, sources, scoring are data, not code.
- Click **Verify on server** to show browser/server parity.
- Save; show the new version snapshot.

## 1:00 — Runs and Pipeline
- Open the Runs panel; show source health and a completed run.
- Open Pipeline; point out explainable fit scores, direction, evidence, and status.
- Open a lead; show the fit breakdown and “Tailor resume” / “Cover letter”.

## 1:30 — Grounded Studio
- Open Studio → a resume.
- Show citations on every block and the grounding pass rate.
- Edit a number to something not in the facts; the block becomes **unsupported** and export is blocked.
- Restore the number; save; approve; export the PDF.
- Mention regenerate + diff vs base.

## 2:10 — Publish
- Open Publish; show a draft with citations and expected outcome.
- Draft from a signal; show the angle, body, and target metric.
- Approve/schedule; open Calendar.

## 2:30 — Insights
- Show source yield, artifact coverage of applied jobs, grounding pass, content target hit rate,
  and LLM cost/fallback rate.
- Close with the architecture: Supabase RLS, queued worker, shared core, grounded generation.

## Reset
Settings → Data → Delete `demo-career-os`, then `npm run db:demo` again.
