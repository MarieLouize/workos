-- Artifacts and their claims are mutated only by the API so grounding checks
-- cannot be bypassed by writing content/status directly from the browser.

drop policy if exists artifacts_write on public.artifacts;
