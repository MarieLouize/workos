-- Remove the transitional WorkOS compatibility views.
-- WorkOS clients now query the workos schema directly.
drop view if exists public.career_profiles;
drop view if exists public.context_facts;
drop view if exists public.context_documents;
drop view if exists public.direction_presets;
drop view if exists public.search_profiles;
drop view if exists public.search_profile_versions;
drop view if exists public.target_companies;
drop view if exists public.scrape_runs;
drop view if exists public.scrape_run_items;
drop view if exists public.opportunities;
drop view if exists public.applications;
drop view if exists public.jobs;
drop view if exists public.artifacts;
drop view if exists public.artifact_claims;
drop view if exists public.llm_runs;
drop view if exists public.usage_counters;
drop view if exists public.audit_log;
drop view if exists public.notifications;
drop view if exists public.signals;
drop view if exists public.content_pieces;
drop view if exists public.post_metrics;
notify pgrst, 'reload schema';
