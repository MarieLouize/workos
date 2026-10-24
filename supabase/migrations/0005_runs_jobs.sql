-- Scrape runs, normalized opportunities, applications, and the job queue.

create table if not exists public.scrape_runs (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  search_profile_id uuid references public.search_profiles (id) on delete set null,
  config_snapshot jsonb not null check (jsonb_typeof(config_snapshot) = 'object'),
  trigger text not null default 'manual' check (trigger in ('manual', 'schedule', 'retry')),
  status text not null default 'queued' check (status in ('queued', 'running', 'completed', 'failed', 'cancelled')),
  stats jsonb not null default '{}'::jsonb check (jsonb_typeof(stats) = 'object'),
  error text,
  started_by uuid references auth.users (id) on delete set null,
  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists scrape_runs_org_idx on public.scrape_runs (org_id, created_at desc);
create index if not exists scrape_runs_profile_idx on public.scrape_runs (search_profile_id, created_at desc);

create trigger scrape_runs_updated_at
  before update on public.scrape_runs
  for each row execute function public.set_updated_at();

create table if not exists public.opportunities (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  career_profile_id uuid not null references public.career_profiles (id) on delete cascade,
  scrape_run_id uuid references public.scrape_runs (id) on delete set null,
  source text not null,
  external_id text,
  url text,
  title text not null,
  company text not null,
  location text,
  geo_eligibility text default 'unknown',
  salary_min numeric,
  salary_max numeric,
  currency text default 'USD',
  seniority text,
  direction text,
  direction_confidence numeric(4, 3) check (direction_confidence is null or direction_confidence between 0 and 1),
  explanation jsonb not null default '{}'::jsonb check (jsonb_typeof(explanation) = 'object'),
  fit_score integer check (fit_score is null or fit_score between 0 and 100),
  fit_rationale text,
  status text not null default 'new' check (status in ('new', 'shortlisted', 'rejected', 'applied', 'archived')),
  dedupe_hash text not null,
  raw jsonb not null default '{}'::jsonb,
  date_posted date,
  discovered_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, career_profile_id, dedupe_hash),
  foreign key (career_profile_id, org_id)
    references public.career_profiles (id, org_id) on delete cascade
);

create index if not exists opportunities_org_idx
  on public.opportunities (org_id, career_profile_id, status, fit_score desc);
create index if not exists opportunities_direction_idx
  on public.opportunities (org_id, direction, fit_score desc);
create unique index if not exists opportunities_external_idx
  on public.opportunities (org_id, source, external_id)
  where external_id is not null;

create trigger opportunities_updated_at
  before update on public.opportunities
  for each row execute function public.set_updated_at();

create table if not exists public.applications (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  opportunity_id uuid not null references public.opportunities (id) on delete cascade,
  owner_user_id uuid references auth.users (id) on delete set null,
  stage text not null default 'draft' check (
    stage in ('draft', 'applied', 'followed_up', 'interviewing', 'offer', 'rejected', 'withdrawn')
  ),
  applied_at timestamptz,
  next_action_at timestamptz,
  notes text,
  outcome text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, opportunity_id, owner_user_id)
);

create index if not exists applications_org_idx on public.applications (org_id, stage, next_action_at);

create trigger applications_updated_at
  before update on public.applications
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Durable queue. v1 uses SKIP LOCKED; swap to pgmq later if needed.
-- ---------------------------------------------------------------------------

create table if not exists public.jobs (
  id uuid primary key default gen_random_uuid(),
  org_id uuid references public.organizations (id) on delete cascade,
  type text not null,
  payload jsonb not null default '{}'::jsonb check (jsonb_typeof(payload) = 'object'),
  status text not null default 'queued' check (status in ('queued', 'running', 'completed', 'failed', 'cancelled')),
  attempts integer not null default 0,
  max_attempts integer not null default 5,
  run_after timestamptz not null default now(),
  locked_by text,
  locked_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists jobs_claim_idx on public.jobs (status, run_after, created_at);

create trigger jobs_updated_at
  before update on public.jobs
  for each row execute function public.set_updated_at();

create or replace function public.claim_job(p_worker text, p_types text[] default null)
returns setof public.jobs
language plpgsql
security definer
set search_path = public
as $$
begin
  return query
  with candidate as (
    select j.id
    from public.jobs j
    where j.status = 'queued'
      and j.run_after <= now()
      and (p_types is null or j.type = any (p_types))
    order by j.run_after, j.created_at
    for update skip locked
    limit 1
  )
  update public.jobs j
  set status = 'running',
      locked_by = p_worker,
      locked_at = now(),
      attempts = j.attempts + 1,
      updated_at = now()
  from candidate c
  where j.id = c.id
  returning j.*;
end;
$$;

create or replace function public.finish_job(p_id uuid, p_status text, p_error text default null)
returns void
language sql
security definer
set search_path = public
as $$
  update public.jobs
  set status = p_status,
      last_error = p_error,
      locked_by = null,
      locked_at = null,
      updated_at = now()
  where id = p_id
    and p_status in ('completed', 'failed', 'cancelled');
$$;

create or replace function public.reap_stale_jobs(p_stale_after interval default interval '15 minutes')
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer;
begin
  with stale as (
    update public.jobs
    set status = case when attempts >= max_attempts then 'failed' else 'queued' end,
        locked_by = null,
        locked_at = null,
        run_after = now(),
        last_error = coalesce(last_error, 'worker lock expired'),
        updated_at = now()
    where status = 'running'
      and locked_at < now() - p_stale_after
    returning 1
  )
  select count(*) into v_count from stale;
  return v_count;
end;
$$;

revoke execute on function public.claim_job(text, text[]) from public, anon, authenticated;
revoke execute on function public.finish_job(uuid, text, text) from public, anon, authenticated;
revoke execute on function public.reap_stale_jobs(interval) from public, anon, authenticated;
grant execute on function public.claim_job(text, text[]) to service_role;
grant execute on function public.finish_job(uuid, text, text) to service_role;
grant execute on function public.reap_stale_jobs(interval) to service_role;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

alter table public.scrape_runs enable row level security;
alter table public.opportunities enable row level security;
alter table public.applications enable row level security;
alter table public.jobs enable row level security;

drop policy if exists scrape_runs_select on public.scrape_runs;
create policy scrape_runs_select on public.scrape_runs
  for select using (public.is_org_member(org_id));

drop policy if exists opportunities_select on public.opportunities;
create policy opportunities_select on public.opportunities
  for select using (public.is_org_member(org_id));

drop policy if exists opportunities_update on public.opportunities;
create policy opportunities_update on public.opportunities
  for update using (public.has_org_role(org_id, array['owner', 'admin', 'member']))
  with check (public.has_org_role(org_id, array['owner', 'admin', 'member']));

drop policy if exists applications_select on public.applications;
create policy applications_select on public.applications
  for select using (public.is_org_member(org_id));

drop policy if exists applications_write on public.applications;
create policy applications_write on public.applications
  for all using (public.has_org_role(org_id, array['owner', 'admin', 'member']))
  with check (public.has_org_role(org_id, array['owner', 'admin', 'member']));

-- jobs is service-role only: no policies.

-- Realtime for run progress and new opportunities.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'scrape_runs'
    ) then
      execute 'alter publication supabase_realtime add table public.scrape_runs';
    end if;
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'opportunities'
    ) then
      execute 'alter publication supabase_realtime add table public.opportunities';
    end if;
  end if;
end;
$$;
