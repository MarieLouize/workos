-- Hunt configuration: direction presets, versioned search profiles, targets.

create table if not exists public.direction_presets (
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
  on public.direction_presets (key) where org_id is null;
create unique index if not exists direction_presets_org_key_idx
  on public.direction_presets (org_id, key) where org_id is not null;

create trigger direction_presets_updated_at
  before update on public.direction_presets
  for each row execute function public.set_updated_at();

create table if not exists public.search_profiles (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  career_profile_id uuid not null references public.career_profiles (id) on delete cascade,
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
    references public.career_profiles (id, org_id) on delete cascade
);

create index if not exists search_profiles_org_idx
  on public.search_profiles (org_id, career_profile_id, active);

create trigger search_profiles_updated_at
  before update on public.search_profiles
  for each row execute function public.set_updated_at();

create table if not exists public.search_profile_versions (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  search_profile_id uuid not null references public.search_profiles (id) on delete cascade,
  version integer not null check (version > 0),
  config jsonb not null check (jsonb_typeof(config) = 'object'),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (search_profile_id, version)
);

create index if not exists search_profile_versions_profile_idx
  on public.search_profile_versions (search_profile_id, version desc);

create or replace function public.version_search_profile()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.search_profile_versions (org_id, search_profile_id, version, config, created_by)
    values (new.org_id, new.id, new.version, new.config, new.created_by);
    return new;
  end if;

  if tg_op = 'UPDATE' and new.config is distinct from old.config then
    new.version := old.version + 1;
    insert into public.search_profile_versions (org_id, search_profile_id, version, config, created_by)
    values (new.org_id, new.id, new.version, new.config, coalesce(auth.uid(), new.created_by));
  end if;

  return new;
end;
$$;

drop trigger if exists a_search_profiles_version on public.search_profiles;
create trigger a_search_profiles_version
  before insert or update on public.search_profiles
  for each row execute function public.version_search_profile();

create table if not exists public.target_companies (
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
  before update on public.target_companies
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

alter table public.direction_presets enable row level security;
alter table public.search_profiles enable row level security;
alter table public.search_profile_versions enable row level security;
alter table public.target_companies enable row level security;

drop policy if exists direction_presets_select on public.direction_presets;
create policy direction_presets_select on public.direction_presets
  for select using (org_id is null or public.is_org_member(org_id));

drop policy if exists direction_presets_write on public.direction_presets;
create policy direction_presets_write on public.direction_presets
  for all using (org_id is not null and public.has_org_role(org_id, array['owner', 'admin', 'member']))
  with check (org_id is not null and public.has_org_role(org_id, array['owner', 'admin', 'member']));

drop policy if exists search_profiles_select on public.search_profiles;
create policy search_profiles_select on public.search_profiles
  for select using (public.is_org_member(org_id));

drop policy if exists search_profiles_write on public.search_profiles;
create policy search_profiles_write on public.search_profiles
  for all using (public.has_org_role(org_id, array['owner', 'admin', 'member']))
  with check (public.has_org_role(org_id, array['owner', 'admin', 'member']));

drop policy if exists search_profile_versions_select on public.search_profile_versions;
create policy search_profile_versions_select on public.search_profile_versions
  for select using (public.is_org_member(org_id));

drop policy if exists target_companies_select on public.target_companies;
create policy target_companies_select on public.target_companies
  for select using (public.is_org_member(org_id));

drop policy if exists target_companies_write on public.target_companies;
create policy target_companies_write on public.target_companies
  for all using (public.has_org_role(org_id, array['owner', 'admin', 'member']))
  with check (public.has_org_role(org_id, array['owner', 'admin', 'member']));
