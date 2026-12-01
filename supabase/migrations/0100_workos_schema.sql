-- WorkOS application schema (ported from the legacy public schema).

-- Identity/tenancy remains in public; app tables live in workos.

-- Transitional public views are created at the end so existing WorkOS code keeps working.

create schema if not exists workos;



-- ===== 0003_context.sql =====

-- Career profiles and the evidence-backed context graph.

create table if not exists workos.career_profiles (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 120),
  kind text not null default 'personal' check (kind in ('personal', 'brand', 'client')),
  headline text,
  location text,
  timezone text not null default 'UTC',
  work_authorization text,
  constraints jsonb not null default '{}'::jsonb check (jsonb_typeof(constraints) = 'object'),
  is_shared boolean not null default true,
  owner_user_id uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, org_id)
);

create index if not exists career_profiles_org_idx on workos.career_profiles (org_id);

create trigger career_profiles_updated_at
  before update on workos.career_profiles
  for each row execute function public.set_updated_at();

create table if not exists workos.context_facts (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  career_profile_id uuid not null references workos.career_profiles (id) on delete cascade,
  kind text not null check (
    kind in ('skill', 'experience', 'metric', 'constraint', 'voice', 'preference', 'education', 'project')
  ),
  key text not null check (char_length(trim(key)) between 1 and 160),
  value jsonb not null check (jsonb_typeof(value) in ('object', 'array', 'string', 'number', 'boolean')),
  evidence text,
  source_url text,
  proof_id text,
  verified boolean not null default false,
  verified_by uuid references auth.users (id) on delete set null,
  last_used_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (career_profile_id, org_id)
    references workos.career_profiles (id, org_id) on delete cascade
);

create index if not exists context_facts_profile_idx
  on workos.context_facts (org_id, career_profile_id, kind);

create index if not exists context_facts_search_idx
  on workos.context_facts using gin (to_tsvector('simple', key));

create trigger context_facts_updated_at
  before update on workos.context_facts
  for each row execute function public.set_updated_at();

create table if not exists workos.context_documents (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  career_profile_id uuid not null references workos.career_profiles (id) on delete cascade,
  kind text not null check (kind in ('resume', 'bio', 'linkedin', 'voice_sample', 'proof', 'other')),
  storage_path text not null,
  extracted jsonb not null default '{}'::jsonb check (jsonb_typeof(extracted) = 'object'),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (career_profile_id, org_id)
    references workos.career_profiles (id, org_id) on delete cascade
);

create index if not exists context_documents_profile_idx
  on workos.context_documents (org_id, career_profile_id, kind);

create trigger context_documents_updated_at
  before update on workos.context_documents
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

alter table workos.career_profiles enable row level security;
alter table workos.context_facts enable row level security;
alter table workos.context_documents enable row level security;

drop policy if exists career_profiles_select on workos.career_profiles;
create policy career_profiles_select on workos.career_profiles
  for select using (public.is_org_member(org_id));

drop policy if exists career_profiles_write on workos.career_profiles;
create policy career_profiles_write on workos.career_profiles
  for all using (public.has_org_role(org_id, array['owner', 'admin', 'member']))
  with check (public.has_org_role(org_id, array['owner', 'admin', 'member']));

drop policy if exists context_facts_select on workos.context_facts;
create policy context_facts_select on workos.context_facts
  for select using (public.is_org_member(org_id));

drop policy if exists context_facts_write on workos.context_facts;
create policy context_facts_write on workos.context_facts
  for all using (public.has_org_role(org_id, array['owner', 'admin', 'member']))
  with check (public.has_org_role(org_id, array['owner', 'admin', 'member']));

drop policy if exists context_documents_select on workos.context_documents;
create policy context_documents_select on workos.context_documents
  for select using (public.is_org_member(org_id));

drop policy if exists context_documents_write on workos.context_documents;
create policy context_documents_write on workos.context_documents
  for all using (public.has_org_role(org_id, array['owner', 'admin', 'member']))
  with check (public.has_org_role(org_id, array['owner', 'admin', 'member']));


-- ===== 0004_hunt_config.sql =====

-- Hunt configuration: direction presets, versioned search profiles, targets.

create table if not exists workos.direction_presets (
  id uuid primary key default gen_random_uuid(),
  org_id uuid references public.organizations (id) on delete cascade,
  key text not null check (key ~ '^[a-z0-9_]+$'),
  label text not null check (char_length(trim(label)) between 1 and 80),
  config jsonb not null check (jsonb_typeof(config) = 'object'),
  is_system boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists direction_presets_system_key_idx
  on workos.direction_presets (key) where org_id is null;
create unique index if not exists direction_presets_org_key_idx
  on workos.direction_presets (org_id, key) where org_id is not null;

create trigger direction_presets_updated_at
  before update on workos.direction_presets
  for each row execute function public.set_updated_at();

create table if not exists workos.search_profiles (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  career_profile_id uuid not null references workos.career_profiles (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 120),
  description text,
  config jsonb not null check (jsonb_typeof(config) = 'object'),
  version integer not null default 1 check (version > 0),
  active boolean not null default true,
  created_by uuid references auth.users (id) on delete set null,
  last_run_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (career_profile_id, org_id)
    references workos.career_profiles (id, org_id) on delete cascade
);

create index if not exists search_profiles_org_idx
  on workos.search_profiles (org_id, career_profile_id, active);

create trigger search_profiles_updated_at
  before update on workos.search_profiles
  for each row execute function public.set_updated_at();

create table if not exists workos.search_profile_versions (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  search_profile_id uuid not null references workos.search_profiles (id) on delete cascade,
  version integer not null check (version > 0),
  config jsonb not null check (jsonb_typeof(config) = 'object'),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (search_profile_id, version)
);

create index if not exists search_profile_versions_profile_idx
  on workos.search_profile_versions (search_profile_id, version desc);

create or replace function public.version_search_profile()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    insert into workos.search_profile_versions (org_id, search_profile_id, version, config, created_by)
    values (new.org_id, new.id, new.version, new.config, new.created_by);
    return new;
  end if;

  if tg_op = 'UPDATE' and new.config is distinct from old.config then
    new.version := old.version + 1;
    insert into workos.search_profile_versions (org_id, search_profile_id, version, config, created_by)
    values (new.org_id, new.id, new.version, new.config, coalesce(auth.uid(), new.created_by));
  end if;

  return new;
end;
$$;

drop trigger if exists a_search_profiles_version on workos.search_profiles;
create trigger a_search_profiles_version
  before insert or update on workos.search_profiles
  for each row execute function public.version_search_profile();

create table if not exists workos.target_companies (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 160),
  ats_type text check (ats_type in ('greenhouse', 'lever', 'ashby', 'workable', 'custom')),
  board_slug text not null,
  active boolean not null default true,
  last_scraped_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, ats_type, board_slug)
);

create trigger target_companies_updated_at
  before update on workos.target_companies
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

alter table workos.direction_presets enable row level security;
alter table workos.search_profiles enable row level security;
alter table workos.search_profile_versions enable row level security;
alter table workos.target_companies enable row level security;

drop policy if exists direction_presets_select on workos.direction_presets;
create policy direction_presets_select on workos.direction_presets
  for select using (org_id is null or public.is_org_member(org_id));

drop policy if exists direction_presets_write on workos.direction_presets;
create policy direction_presets_write on workos.direction_presets
  for all using (org_id is not null and public.has_org_role(org_id, array['owner', 'admin', 'member']))
  with check (org_id is not null and public.has_org_role(org_id, array['owner', 'admin', 'member']));

drop policy if exists search_profiles_select on workos.search_profiles;
create policy search_profiles_select on workos.search_profiles
  for select using (public.is_org_member(org_id));

drop policy if exists search_profiles_write on workos.search_profiles;
create policy search_profiles_write on workos.search_profiles
  for all using (public.has_org_role(org_id, array['owner', 'admin', 'member']))
  with check (public.has_org_role(org_id, array['owner', 'admin', 'member']));

drop policy if exists search_profile_versions_select on workos.search_profile_versions;
create policy search_profile_versions_select on workos.search_profile_versions
  for select using (public.is_org_member(org_id));

drop policy if exists target_companies_select on workos.target_companies;
create policy target_companies_select on workos.target_companies
  for select using (public.is_org_member(org_id));

drop policy if exists target_companies_write on workos.target_companies;
create policy target_companies_write on workos.target_companies
  for all using (public.has_org_role(org_id, array['owner', 'admin', 'member']))
  with check (public.has_org_role(org_id, array['owner', 'admin', 'member']));


-- ===== 0005_runs_jobs.sql =====

-- Scrape runs, normalized opportunities, applications, and the job queue.

create table if not exists workos.scrape_runs (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  search_profile_id uuid references workos.search_profiles (id) on delete set null,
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

create index if not exists scrape_runs_org_idx on workos.scrape_runs (org_id, created_at desc);
create index if not exists scrape_runs_profile_idx on workos.scrape_runs (search_profile_id, created_at desc);

create trigger scrape_runs_updated_at
  before update on workos.scrape_runs
  for each row execute function public.set_updated_at();

create table if not exists workos.opportunities (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  career_profile_id uuid not null references workos.career_profiles (id) on delete cascade,
  scrape_run_id uuid references workos.scrape_runs (id) on delete set null,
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
    references workos.career_profiles (id, org_id) on delete cascade
);

create index if not exists opportunities_org_idx
  on workos.opportunities (org_id, career_profile_id, status, fit_score desc);
create index if not exists opportunities_direction_idx
  on workos.opportunities (org_id, direction, fit_score desc);
create unique index if not exists opportunities_external_idx
  on workos.opportunities (org_id, source, external_id)
  where external_id is not null;

create trigger opportunities_updated_at
  before update on workos.opportunities
  for each row execute function public.set_updated_at();

create table if not exists workos.applications (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  opportunity_id uuid not null references workos.opportunities (id) on delete cascade,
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

create index if not exists applications_org_idx on workos.applications (org_id, stage, next_action_at);

create trigger applications_updated_at
  before update on workos.applications
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Durable queue. v1 uses SKIP LOCKED; swap to pgmq later if needed.
-- ---------------------------------------------------------------------------

create table if not exists workos.jobs (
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

create index if not exists jobs_claim_idx on workos.jobs (status, run_after, created_at);

create trigger jobs_updated_at
  before update on workos.jobs
  for each row execute function public.set_updated_at();

create or replace function public.claim_job(p_worker text, p_types text[] default null)
returns setof workos.jobs
language plpgsql
security definer
set search_path = public
as $$
begin
  return query
  with candidate as (
    select j.id
    from workos.jobs j
    where j.status = 'queued'
      and j.run_after <= now()
      and (p_types is null or j.type = any (p_types))
    order by j.run_after, j.created_at
    for update skip locked
    limit 1
  )
  update workos.jobs j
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
  update workos.jobs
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
    update workos.jobs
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

alter table workos.scrape_runs enable row level security;
alter table workos.opportunities enable row level security;
alter table workos.applications enable row level security;
alter table workos.jobs enable row level security;

drop policy if exists scrape_runs_select on workos.scrape_runs;
create policy scrape_runs_select on workos.scrape_runs
  for select using (public.is_org_member(org_id));

drop policy if exists opportunities_select on workos.opportunities;
create policy opportunities_select on workos.opportunities
  for select using (public.is_org_member(org_id));

drop policy if exists opportunities_update on workos.opportunities;
create policy opportunities_update on workos.opportunities
  for update using (public.has_org_role(org_id, array['owner', 'admin', 'member']))
  with check (public.has_org_role(org_id, array['owner', 'admin', 'member']));

drop policy if exists applications_select on workos.applications;
create policy applications_select on workos.applications
  for select using (public.is_org_member(org_id));

drop policy if exists applications_write on workos.applications;
create policy applications_write on workos.applications
  for all using (public.has_org_role(org_id, array['owner', 'admin', 'member']))
  with check (public.has_org_role(org_id, array['owner', 'admin', 'member']));

-- jobs is service-role only: no policies.

-- Realtime for run progress and new opportunities.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'workos' and tablename = 'scrape_runs'
    ) then
      execute 'alter publication supabase_realtime add table workos.scrape_runs';
    end if;
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'workos' and tablename = 'opportunities'
    ) then
      execute 'alter publication supabase_realtime add table workos.opportunities';
    end if;
  end if;
end;
$$;


-- ===== 0006_artifacts_platform.sql =====

-- Grounded artifacts, LLM traces, usage, audit, notifications, and storage.

create table if not exists workos.artifacts (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  career_profile_id uuid not null references workos.career_profiles (id) on delete cascade,
  opportunity_id uuid references workos.opportunities (id) on delete set null,
  kind text not null check (
    kind in ('resume', 'cover_letter', 'form_answer', 'outreach', 'content_draft', 'content_angle')
  ),
  status text not null default 'draft' check (status in ('draft', 'needs_evidence', 'approved', 'exported', 'archived')),
  title text not null check (char_length(trim(title)) between 1 and 200),
  content jsonb not null default '{}'::jsonb check (jsonb_typeof(content) = 'object'),
  content_markdown text,
  storage_path text,
  model text,
  prompt_version text,
  base_artifact_id uuid references workos.artifacts (id) on delete set null,
  created_by uuid references auth.users (id) on delete set null,
  approved_by uuid references auth.users (id) on delete set null,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (career_profile_id, org_id)
    references workos.career_profiles (id, org_id) on delete cascade
);

create index if not exists artifacts_org_idx on workos.artifacts (org_id, career_profile_id, kind, created_at desc);
create index if not exists artifacts_opportunity_idx on workos.artifacts (opportunity_id);

create trigger artifacts_updated_at
  before update on workos.artifacts
  for each row execute function public.set_updated_at();

create table if not exists workos.artifact_claims (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  artifact_id uuid not null references workos.artifacts (id) on delete cascade,
  claim_text text not null,
  fact_id uuid references workos.context_facts (id) on delete set null,
  support text not null default 'unsupported' check (support in ('supported', 'weak', 'unsupported')),
  audit_note text,
  created_at timestamptz not null default now()
);

create index if not exists artifact_claims_artifact_idx on workos.artifact_claims (artifact_id);

create table if not exists workos.llm_runs (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  task text not null,
  provider text not null,
  model text not null,
  prompt_version text,
  input_tokens integer,
  output_tokens integer,
  cost_usd numeric(12, 6),
  latency_ms integer,
  status text not null default 'succeeded' check (status in ('succeeded', 'failed', 'fallback')),
  error text,
  trace jsonb not null default '{}'::jsonb check (jsonb_typeof(trace) = 'object'),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists llm_runs_org_idx on workos.llm_runs (org_id, created_at desc);

create table if not exists workos.usage_counters (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  period_start date not null,
  scrapes integer not null default 0 check (scrapes >= 0),
  generations integer not null default 0 check (generations >= 0),
  tokens integer not null default 0 check (tokens >= 0),
  storage_bytes bigint not null default 0 check (storage_bytes >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, period_start)
);

create trigger usage_counters_updated_at
  before update on workos.usage_counters
  for each row execute function public.set_updated_at();

create table if not exists workos.audit_log (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  actor_id uuid references auth.users (id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id text,
  before jsonb,
  after jsonb,
  ip inet,
  created_at timestamptz not null default now()
);

create index if not exists audit_log_org_idx on workos.audit_log (org_id, created_at desc);

create table if not exists workos.notifications (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null,
  payload jsonb not null default '{}'::jsonb check (jsonb_typeof(payload) = 'object'),
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists notifications_user_idx on workos.notifications (user_id, read_at, created_at desc);

-- ---------------------------------------------------------------------------
-- Storage
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public)
values ('artifacts', 'artifacts', false)
on conflict (id) do nothing;

drop policy if exists artifacts_read on storage.objects;
create policy artifacts_read on storage.objects
  for select to authenticated
  using (
    bucket_id = 'artifacts'
    and public.is_org_member((storage.foldername(name))[1]::uuid)
  );

drop policy if exists artifacts_write on storage.objects;
create policy artifacts_write on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'artifacts'
    and public.has_org_role((storage.foldername(name))[1]::uuid, array['owner', 'admin', 'member'])
  );

drop policy if exists artifacts_update on storage.objects;
create policy artifacts_update on storage.objects
  for update to authenticated
  using (
    bucket_id = 'artifacts'
    and public.has_org_role((storage.foldername(name))[1]::uuid, array['owner', 'admin', 'member'])
  );

drop policy if exists artifacts_delete on storage.objects;
create policy artifacts_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'artifacts'
    and public.has_org_role((storage.foldername(name))[1]::uuid, array['owner', 'admin', 'member'])
  );

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

alter table workos.artifacts enable row level security;
alter table workos.artifact_claims enable row level security;
alter table workos.llm_runs enable row level security;
alter table workos.usage_counters enable row level security;
alter table workos.audit_log enable row level security;
alter table workos.notifications enable row level security;

drop policy if exists artifacts_select on workos.artifacts;
create policy artifacts_select on workos.artifacts
  for select using (public.is_org_member(org_id));

drop policy if exists artifacts_write on workos.artifacts;
create policy artifacts_write on workos.artifacts
  for all using (public.has_org_role(org_id, array['owner', 'admin', 'member']))
  with check (public.has_org_role(org_id, array['owner', 'admin', 'member']));

drop policy if exists artifact_claims_select on workos.artifact_claims;
create policy artifact_claims_select on workos.artifact_claims
  for select using (public.is_org_member(org_id));

drop policy if exists llm_runs_select on workos.llm_runs;
create policy llm_runs_select on workos.llm_runs
  for select using (public.is_org_member(org_id));

drop policy if exists usage_counters_select on workos.usage_counters;
create policy usage_counters_select on workos.usage_counters
  for select using (public.is_org_member(org_id));

drop policy if exists audit_log_select on workos.audit_log;
create policy audit_log_select on workos.audit_log
  for select using (public.has_org_role(org_id, array['owner', 'admin']));

drop policy if exists notifications_select on workos.notifications;
create policy notifications_select on workos.notifications
  for select using (user_id = auth.uid() and public.is_org_member(org_id));

drop policy if exists notifications_update on workos.notifications;
create policy notifications_update on workos.notifications
  for update using (user_id = auth.uid()) with check (user_id = auth.uid());

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'workos' and tablename = 'artifacts'
    ) then
      execute 'alter publication supabase_realtime add table workos.artifacts';
    end if;
  end if;
end;
$$;


-- ===== 0007_publish.sql =====

-- Publish module: signals, content pieces, and measured outcomes.

create table if not exists workos.signals (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  career_profile_id uuid not null references workos.career_profiles (id) on delete cascade,
  source text not null,
  url text,
  title text not null,
  body text,
  tags text[] not null default '{}',
  status text not null default 'new' check (status in ('new', 'saved', 'used', 'rejected')),
  captured_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (career_profile_id, org_id)
    references workos.career_profiles (id, org_id) on delete cascade
);

create index if not exists signals_org_idx on workos.signals (org_id, career_profile_id, status, captured_at desc);

create trigger signals_updated_at
  before update on workos.signals
  for each row execute function public.set_updated_at();

create table if not exists workos.content_pieces (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  career_profile_id uuid not null references workos.career_profiles (id) on delete cascade,
  signal_id uuid references workos.signals (id) on delete set null,
  format text not null check (format in ('single', 'thread', 'card', 'reply', 'article')),
  platform text not null check (platform in ('linkedin', 'x', 'instagram', 'threads', 'blog', 'other')),
  body text not null,
  status text not null default 'idea' check (
    status in ('idea', 'draft', 'needs_review', 'approved', 'scheduled', 'posted', 'measured', 'rejected')
  ),
  expected_outcome jsonb not null default '{}'::jsonb check (jsonb_typeof(expected_outcome) = 'object'),
  decision_note text,
  scheduled_for timestamptz,
  posted_url text,
  posted_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  approved_by uuid references auth.users (id) on delete set null,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (career_profile_id, org_id)
    references workos.career_profiles (id, org_id) on delete cascade
);

create index if not exists content_pieces_org_idx
  on workos.content_pieces (org_id, career_profile_id, status, scheduled_for);

create trigger content_pieces_updated_at
  before update on workos.content_pieces
  for each row execute function public.set_updated_at();

create table if not exists workos.post_metrics (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  content_piece_id uuid not null references workos.content_pieces (id) on delete cascade,
  metric text not null,
  value numeric not null,
  captured_at timestamptz not null default now(),
  unique (content_piece_id, metric, captured_at)
);

create index if not exists post_metrics_piece_idx on workos.post_metrics (content_piece_id, metric);

alter table workos.signals enable row level security;
alter table workos.content_pieces enable row level security;
alter table workos.post_metrics enable row level security;

drop policy if exists signals_select on workos.signals;
create policy signals_select on workos.signals
  for select using (public.is_org_member(org_id));

drop policy if exists signals_write on workos.signals;
create policy signals_write on workos.signals
  for all using (public.has_org_role(org_id, array['owner', 'admin', 'member']))
  with check (public.has_org_role(org_id, array['owner', 'admin', 'member']));

drop policy if exists content_pieces_select on workos.content_pieces;
create policy content_pieces_select on workos.content_pieces
  for select using (public.is_org_member(org_id));

drop policy if exists content_pieces_write on workos.content_pieces;
create policy content_pieces_write on workos.content_pieces
  for all using (public.has_org_role(org_id, array['owner', 'admin', 'member']))
  with check (public.has_org_role(org_id, array['owner', 'admin', 'member']));

drop policy if exists post_metrics_select on workos.post_metrics;
create policy post_metrics_select on workos.post_metrics
  for select using (public.is_org_member(org_id));

drop policy if exists post_metrics_write on workos.post_metrics;
create policy post_metrics_write on workos.post_metrics
  for all using (public.has_org_role(org_id, array['owner', 'admin', 'member']))
  with check (public.has_org_role(org_id, array['owner', 'admin', 'member']));


-- ===== 0008_run_items.sql =====

-- Per-run opportunity ledger: enables run diffs without mutating history.

create table if not exists workos.scrape_run_items (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  run_id uuid not null references workos.scrape_runs (id) on delete cascade,
  opportunity_id uuid not null references workos.opportunities (id) on delete cascade,
  fit_score integer check (fit_score is null or fit_score between 0 and 100),
  direction text,
  created_at timestamptz not null default now(),
  unique (run_id, opportunity_id)
);

create index if not exists scrape_run_items_run_idx on workos.scrape_run_items (run_id, fit_score desc);
create index if not exists scrape_run_items_opportunity_idx on workos.scrape_run_items (opportunity_id);

alter table workos.scrape_run_items enable row level security;

drop policy if exists scrape_run_items_select on workos.scrape_run_items;
create policy scrape_run_items_select on workos.scrape_run_items
  for select using (public.is_org_member(org_id));


-- ===== 0009_active_run_guard.sql =====

-- Prevent two concurrent runs for the same search profile.

create unique index if not exists scrape_runs_one_active_idx
  on workos.scrape_runs (search_profile_id)
  where status in ('queued', 'running') and search_profile_id is not null;


-- ===== 0010_opportunity_description.sql =====

-- Store the normalized listing body so artifact generation does not need to
-- refetch the source or parse raw payloads.

alter table workos.opportunities
  add column if not exists description text;


-- ===== 0011_artifact_write_boundary.sql =====

-- Artifacts and their claims are mutated only by the API so grounding checks
-- cannot be bypassed by writing content/status directly from the browser.

drop policy if exists artifacts_write on workos.artifacts;


-- Phase 4: atomic usage increments, last-owner protection, safer member removal.

create or replace function public.increment_usage(
  p_org uuid,
  p_scrapes integer default 0,
  p_generations integer default 0,
  p_tokens integer default 0
)
returns workos.usage_counters
language plpgsql
security definer
set search_path = public
as $$
declare
  v_period date := date_trunc('month', timezone('utc', now()))::date;
  v_row workos.usage_counters;
begin
  insert into workos.usage_counters (org_id, period_start)
  values (p_org, v_period)
  on conflict (org_id, period_start) do update
    set scrapes = workos.usage_counters.scrapes + greatest(0, p_scrapes),
        generations = workos.usage_counters.generations + greatest(0, p_generations),
        tokens = workos.usage_counters.tokens + greatest(0, p_tokens),
        updated_at = now()
  returning * into v_row;

  return v_row;
end;
$$;

revoke execute on function public.increment_usage(uuid, integer, integer, integer) from public, anon, authenticated;
grant execute on function public.increment_usage(uuid, integer, integer, integer) to service_role;



-- ===== 0013_profile_limit.sql =====

-- Enforce the active search-profile limit for the organization's plan, even if
-- a member writes to search_profiles directly through PostgREST.

create or replace function public.plan_profile_limit(p_plan text)
returns integer
language sql
immutable
as $$
  select case p_plan
    when 'pro' then 10
    when 'team' then 50
    else 2
  end;
$$;

create or replace function public.enforce_active_profile_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_plan text;
  v_limit integer;
  v_count integer;
begin
  if not new.active then
    return new;
  end if;

  if tg_op = 'UPDATE' and old.active is true then
    return new;
  end if;

  select plan into v_plan from public.organizations where id = new.org_id;
  v_limit := public.plan_profile_limit(v_plan);

  select count(*) into v_count
  from workos.search_profiles
  where org_id = new.org_id
    and active = true;

  if v_count >= v_limit then
    raise exception 'This plan allows % active search profiles', v_limit using errcode = '23514';
  end if;

  return new;
end;
$$;

drop trigger if exists search_profiles_active_limit on workos.search_profiles;
create trigger search_profiles_active_limit
  before insert or update of active on workos.search_profiles
  for each row execute function public.enforce_active_profile_limit();


-- ===== 0015_content_trace.sql =====

-- Citations and generation trace for Publish content.

alter table workos.content_pieces
  add column if not exists fact_ids uuid[] not null default '{}',
  add column if not exists model text,
  add column if not exists prompt_version text,
  add column if not exists angle text;


-- ===== 0017_fix_profile_version_trigger.sql =====

-- The initial version row references search_profiles, so it must run AFTER the
-- parent insert. Updates still need BEFORE UPDATE to increment the version.

drop trigger if exists a_search_profiles_version on workos.search_profiles;
drop trigger if exists a_search_profiles_version_insert on workos.search_profiles;
drop trigger if exists a_search_profiles_version_update on workos.search_profiles;

create trigger a_search_profiles_version_insert
  after insert on workos.search_profiles
  for each row execute function public.version_search_profile();

create trigger a_search_profiles_version_update
  before update on workos.search_profiles
  for each row execute function public.version_search_profile();


-- ===== 0018_context_fields.sql =====

-- Richer career-profile context, publishing defaults, and application defaults.

alter table workos.career_profiles
  add column if not exists email text,
  add column if not exists phone text,
  add column if not exists pronouns text,
  add column if not exists links jsonb not null default '{}'::jsonb
    check (jsonb_typeof(links) = 'object'),
  add column if not exists availability text,
  add column if not exists notice_period text,
  add column if not exists salary_min integer
    check (salary_min is null or salary_min >= 0),
  add column if not exists salary_currency text not null default 'USD',
  add column if not exists remote_preference text
    check (remote_preference in ('remote', 'hybrid', 'onsite', 'flexible')),
  add column if not exists summary text,
  add column if not exists base_resume_path text,
  add column if not exists application_defaults jsonb not null default '{}'::jsonb
    check (jsonb_typeof(application_defaults) = 'object'),
  add column if not exists publishing_context jsonb not null default '{}'::jsonb
    check (jsonb_typeof(publishing_context) = 'object');

alter table workos.context_facts
  add column if not exists verified_at timestamptz;

-- Transitional compatibility views for WorkOS code that still uses public.*.
-- New apps must query their own schema directly; these are a WorkOS port bridge.
create or replace view public.career_profiles with (security_invoker = true) as select * from workos.career_profiles;
create or replace view public.context_facts with (security_invoker = true) as select * from workos.context_facts;
create or replace view public.context_documents with (security_invoker = true) as select * from workos.context_documents;
create or replace view public.direction_presets with (security_invoker = true) as select * from workos.direction_presets;
create or replace view public.search_profiles with (security_invoker = true) as select * from workos.search_profiles;
create or replace view public.search_profile_versions with (security_invoker = true) as select * from workos.search_profile_versions;
create or replace view public.target_companies with (security_invoker = true) as select * from workos.target_companies;
create or replace view public.scrape_runs with (security_invoker = true) as select * from workos.scrape_runs;
create or replace view public.opportunities with (security_invoker = true) as select * from workos.opportunities;
create or replace view public.applications with (security_invoker = true) as select * from workos.applications;
create or replace view public.jobs with (security_invoker = true) as select * from workos.jobs;
create or replace view public.artifacts with (security_invoker = true) as select * from workos.artifacts;
create or replace view public.artifact_claims with (security_invoker = true) as select * from workos.artifact_claims;
create or replace view public.llm_runs with (security_invoker = true) as select * from workos.llm_runs;
create or replace view public.usage_counters with (security_invoker = true) as select * from workos.usage_counters;
create or replace view public.audit_log with (security_invoker = true) as select * from workos.audit_log;
create or replace view public.notifications with (security_invoker = true) as select * from workos.notifications;
create or replace view public.signals with (security_invoker = true) as select * from workos.signals;
create or replace view public.content_pieces with (security_invoker = true) as select * from workos.content_pieces;
create or replace view public.post_metrics with (security_invoker = true) as select * from workos.post_metrics;
create or replace view public.scrape_run_items with (security_invoker = true) as select * from workos.scrape_run_items;

grant usage on schema workos to authenticated, service_role;
grant select, insert, update, delete on all tables in schema workos to authenticated, service_role;
grant usage, select on all sequences in schema workos to authenticated, service_role;
grant select, insert, update, delete on public.career_profiles to authenticated, service_role;
grant select, insert, update, delete on public.context_facts to authenticated, service_role;
grant select, insert, update, delete on public.context_documents to authenticated, service_role;
grant select, insert, update, delete on public.direction_presets to authenticated, service_role;
grant select, insert, update, delete on public.search_profiles to authenticated, service_role;
grant select, insert, update, delete on public.search_profile_versions to authenticated, service_role;
grant select, insert, update, delete on public.target_companies to authenticated, service_role;
grant select, insert, update, delete on public.scrape_runs to authenticated, service_role;
grant select, insert, update, delete on public.opportunities to authenticated, service_role;
grant select, insert, update, delete on public.applications to authenticated, service_role;
grant select, insert, update, delete on public.jobs to authenticated, service_role;
grant select, insert, update, delete on public.artifacts to authenticated, service_role;
grant select, insert, update, delete on public.artifact_claims to authenticated, service_role;
grant select, insert, update, delete on public.llm_runs to authenticated, service_role;
grant select, insert, update, delete on public.usage_counters to authenticated, service_role;
grant select, insert, update, delete on public.audit_log to authenticated, service_role;
grant select, insert, update, delete on public.notifications to authenticated, service_role;
grant select, insert, update, delete on public.signals to authenticated, service_role;
grant select, insert, update, delete on public.content_pieces to authenticated, service_role;
grant select, insert, update, delete on public.post_metrics to authenticated, service_role;
grant select, insert, update, delete on public.scrape_run_items to authenticated, service_role;

notify pgrst, 'reload schema';

