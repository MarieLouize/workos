-- Grounded artifacts, LLM traces, usage, audit, notifications, and storage.

create table if not exists public.artifacts (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  career_profile_id uuid not null references public.career_profiles (id) on delete cascade,
  opportunity_id uuid references public.opportunities (id) on delete set null,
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
  base_artifact_id uuid references public.artifacts (id) on delete set null,
  created_by uuid references auth.users (id) on delete set null,
  approved_by uuid references auth.users (id) on delete set null,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (career_profile_id, org_id)
    references public.career_profiles (id, org_id) on delete cascade
);

create index if not exists artifacts_org_idx on public.artifacts (org_id, career_profile_id, kind, created_at desc);
create index if not exists artifacts_opportunity_idx on public.artifacts (opportunity_id);

create trigger artifacts_updated_at
  before update on public.artifacts
  for each row execute function public.set_updated_at();

create table if not exists public.artifact_claims (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  artifact_id uuid not null references public.artifacts (id) on delete cascade,
  claim_text text not null,
  fact_id uuid references public.context_facts (id) on delete set null,
  support text not null default 'unsupported' check (support in ('supported', 'weak', 'unsupported')),
  audit_note text,
  created_at timestamptz not null default now()
);

create index if not exists artifact_claims_artifact_idx on public.artifact_claims (artifact_id);

create table if not exists public.llm_runs (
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

create index if not exists llm_runs_org_idx on public.llm_runs (org_id, created_at desc);

create table if not exists public.usage_counters (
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
  before update on public.usage_counters
  for each row execute function public.set_updated_at();

create table if not exists public.audit_log (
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

create index if not exists audit_log_org_idx on public.audit_log (org_id, created_at desc);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null,
  payload jsonb not null default '{}'::jsonb check (jsonb_typeof(payload) = 'object'),
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists notifications_user_idx on public.notifications (user_id, read_at, created_at desc);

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

alter table public.artifacts enable row level security;
alter table public.artifact_claims enable row level security;
alter table public.llm_runs enable row level security;
alter table public.usage_counters enable row level security;
alter table public.audit_log enable row level security;
alter table public.notifications enable row level security;

drop policy if exists artifacts_select on public.artifacts;
create policy artifacts_select on public.artifacts
  for select using (public.is_org_member(org_id));

drop policy if exists artifacts_write on public.artifacts;
create policy artifacts_write on public.artifacts
  for all using (public.has_org_role(org_id, array['owner', 'admin', 'member']))
  with check (public.has_org_role(org_id, array['owner', 'admin', 'member']));

drop policy if exists artifact_claims_select on public.artifact_claims;
create policy artifact_claims_select on public.artifact_claims
  for select using (public.is_org_member(org_id));

drop policy if exists llm_runs_select on public.llm_runs;
create policy llm_runs_select on public.llm_runs
  for select using (public.is_org_member(org_id));

drop policy if exists usage_counters_select on public.usage_counters;
create policy usage_counters_select on public.usage_counters
  for select using (public.is_org_member(org_id));

drop policy if exists audit_log_select on public.audit_log;
create policy audit_log_select on public.audit_log
  for select using (public.has_org_role(org_id, array['owner', 'admin']));

drop policy if exists notifications_select on public.notifications;
create policy notifications_select on public.notifications
  for select using (user_id = auth.uid() and public.is_org_member(org_id));

drop policy if exists notifications_update on public.notifications;
create policy notifications_update on public.notifications
  for update using (user_id = auth.uid()) with check (user_id = auth.uid());

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'artifacts'
    ) then
      execute 'alter publication supabase_realtime add table public.artifacts';
    end if;
  end if;
end;
$$;
