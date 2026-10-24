-- Per-run opportunity ledger: enables run diffs without mutating history.

create table if not exists public.scrape_run_items (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  run_id uuid not null references public.scrape_runs (id) on delete cascade,
  opportunity_id uuid not null references public.opportunities (id) on delete cascade,
  fit_score integer check (fit_score is null or fit_score between 0 and 100),
  direction text,
  created_at timestamptz not null default now(),
  unique (run_id, opportunity_id)
);

create index if not exists scrape_run_items_run_idx on public.scrape_run_items (run_id, fit_score desc);
create index if not exists scrape_run_items_opportunity_idx on public.scrape_run_items (opportunity_id);

alter table public.scrape_run_items enable row level security;

drop policy if exists scrape_run_items_select on public.scrape_run_items;
create policy scrape_run_items_select on public.scrape_run_items
  for select using (public.is_org_member(org_id));
