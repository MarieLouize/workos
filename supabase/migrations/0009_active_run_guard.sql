-- Prevent two concurrent runs for the same search profile.

create unique index if not exists scrape_runs_one_active_idx
  on public.scrape_runs (search_profile_id)
  where status in ('queued', 'running') and search_profile_id is not null;
