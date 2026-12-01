-- Unified scrape sync: one scheduled batch across all active search profiles.

create table if not exists workos.sync_schedule (
  org_id uuid primary key references public.organizations (id) on delete cascade,
  enabled boolean not null default true,
  cron text not null default '0 7 * * *',
  timezone text not null default 'UTC',
  max_results integer not null default 100 check (max_results between 1 and 1000),
  last_enqueued_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists sync_schedule_updated_at on workos.sync_schedule;
create trigger sync_schedule_updated_at
  before update on workos.sync_schedule
  for each row execute function public.set_updated_at();

create table if not exists workos.sync_runs (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  trigger text not null default 'manual' check (trigger in ('manual', 'schedule', 'retry')),
  status text not null default 'queued' check (status in ('queued', 'running', 'completed', 'failed', 'cancelled')),
  error text,
  started_by uuid references auth.users (id) on delete set null,
  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists sync_runs_org_idx on workos.sync_runs (org_id, created_at desc);

drop trigger if exists sync_runs_updated_at on workos.sync_runs;
create trigger sync_runs_updated_at
  before update on workos.sync_runs
  for each row execute function public.set_updated_at();

alter table workos.scrape_runs
  add column if not exists sync_run_id uuid references workos.sync_runs (id) on delete set null;

create index if not exists scrape_runs_sync_idx on workos.scrape_runs (sync_run_id, created_at desc);

create or replace function workos.refresh_sync_run_status(p_sync_run_id uuid)
returns void
language plpgsql
security definer
set search_path = workos, public
as $$
declare
  v_total integer := 0;
  v_queued integer := 0;
  v_running integer := 0;
  v_completed integer := 0;
  v_failed integer := 0;
  v_cancelled integer := 0;
  v_status text;
  v_started timestamptz;
  v_finished timestamptz;
begin
  select
    count(*),
    count(*) filter (where status = 'queued'),
    count(*) filter (where status = 'running'),
    count(*) filter (where status = 'completed'),
    count(*) filter (where status = 'failed'),
    count(*) filter (where status = 'cancelled'),
    min(started_at)
  into v_total, v_queued, v_running, v_completed, v_failed, v_cancelled, v_started
  from workos.scrape_runs
  where sync_run_id = p_sync_run_id;

  if v_total = 0 then
    return;
  end if;

  v_status := case
    when v_running > 0 then 'running'
    when v_queued > 0 then 'queued'
    when v_completed > 0 then 'completed'
    when v_failed > 0 then 'failed'
    else 'cancelled'
  end;

  if v_queued = 0 and v_running = 0 then
    select max(finished_at) into v_finished
    from workos.scrape_runs
    where sync_run_id = p_sync_run_id;
  end if;

  update workos.sync_runs
  set status = v_status,
      started_at = coalesce(started_at, v_started),
      finished_at = v_finished,
      updated_at = now()
  where id = p_sync_run_id;
end;
$$;

create or replace function workos.on_scrape_run_sync_change()
returns trigger
language plpgsql
security definer
set search_path = workos, public
as $$
begin
  if new.sync_run_id is not null then
    perform workos.refresh_sync_run_status(new.sync_run_id);
  end if;
  return new;
end;
$$;

drop trigger if exists scrape_runs_sync_status on workos.scrape_runs;
create trigger scrape_runs_sync_status
  after insert or update of status, started_at, finished_at on workos.scrape_runs
  for each row
  when (new.sync_run_id is not null)
  execute function workos.on_scrape_run_sync_change();

alter table workos.sync_schedule enable row level security;
alter table workos.sync_runs enable row level security;

drop policy if exists sync_schedule_select on workos.sync_schedule;
create policy sync_schedule_select on workos.sync_schedule
  for select using (public.is_org_member(org_id));

drop policy if exists sync_schedule_write on workos.sync_schedule;
create policy sync_schedule_write on workos.sync_schedule
  for all using (public.has_org_role(org_id, array['owner', 'admin', 'member']))
  with check (public.has_org_role(org_id, array['owner', 'admin', 'member']));

drop policy if exists sync_runs_select on workos.sync_runs;
create policy sync_runs_select on workos.sync_runs
  for select using (public.is_org_member(org_id));

insert into workos.sync_schedule (org_id)
select id from public.organizations
on conflict (org_id) do nothing;

create or replace function workos.create_default_sync_schedule()
returns trigger
language plpgsql
security definer
set search_path = workos, public
as $$
begin
  insert into workos.sync_schedule (org_id)
  values (new.id)
  on conflict (org_id) do nothing;
  return new;
end;
$$;

drop trigger if exists organizations_default_sync_schedule on public.organizations;
create trigger organizations_default_sync_schedule
  after insert on public.organizations
  for each row execute function workos.create_default_sync_schedule();

notify pgrst, 'reload schema';
