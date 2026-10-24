-- Career profiles and the evidence-backed context graph.

create table if not exists public.career_profiles (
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

create index if not exists career_profiles_org_idx on public.career_profiles (org_id);

create trigger career_profiles_updated_at
  before update on public.career_profiles
  for each row execute function public.set_updated_at();

create table if not exists public.context_facts (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  career_profile_id uuid not null references public.career_profiles (id) on delete cascade,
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
    references public.career_profiles (id, org_id) on delete cascade
);

create index if not exists context_facts_profile_idx
  on public.context_facts (org_id, career_profile_id, kind);

create index if not exists context_facts_search_idx
  on public.context_facts using gin (to_tsvector('simple', key));

create trigger context_facts_updated_at
  before update on public.context_facts
  for each row execute function public.set_updated_at();

create table if not exists public.context_documents (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  career_profile_id uuid not null references public.career_profiles (id) on delete cascade,
  kind text not null check (kind in ('resume', 'bio', 'linkedin', 'voice_sample', 'proof', 'other')),
  storage_path text not null,
  extracted jsonb not null default '{}'::jsonb check (jsonb_typeof(extracted) = 'object'),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (career_profile_id, org_id)
    references public.career_profiles (id, org_id) on delete cascade
);

create index if not exists context_documents_profile_idx
  on public.context_documents (org_id, career_profile_id, kind);

create trigger context_documents_updated_at
  before update on public.context_documents
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

alter table public.career_profiles enable row level security;
alter table public.context_facts enable row level security;
alter table public.context_documents enable row level security;

drop policy if exists career_profiles_select on public.career_profiles;
create policy career_profiles_select on public.career_profiles
  for select using (public.is_org_member(org_id));

drop policy if exists career_profiles_write on public.career_profiles;
create policy career_profiles_write on public.career_profiles
  for all using (public.has_org_role(org_id, array['owner', 'admin', 'member']))
  with check (public.has_org_role(org_id, array['owner', 'admin', 'member']));

drop policy if exists context_facts_select on public.context_facts;
create policy context_facts_select on public.context_facts
  for select using (public.is_org_member(org_id));

drop policy if exists context_facts_write on public.context_facts;
create policy context_facts_write on public.context_facts
  for all using (public.has_org_role(org_id, array['owner', 'admin', 'member']))
  with check (public.has_org_role(org_id, array['owner', 'admin', 'member']));

drop policy if exists context_documents_select on public.context_documents;
create policy context_documents_select on public.context_documents
  for select using (public.is_org_member(org_id));

drop policy if exists context_documents_write on public.context_documents;
create policy context_documents_write on public.context_documents
  for all using (public.has_org_role(org_id, array['owner', 'admin', 'member']))
  with check (public.has_org_role(org_id, array['owner', 'admin', 'member']));
