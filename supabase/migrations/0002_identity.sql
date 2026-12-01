-- Identity, organizations, teams, invitations, and RLS helpers.

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text,
  avatar_url text,
  timezone text not null default 'UTC',
  locale text not null default 'en',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, avatar_url)
  values (
    new.id,
    coalesce(
      new.raw_user_meta_data ->> 'full_name',
      new.raw_user_meta_data ->> 'name',
      split_part(coalesce(new.email, ''), '@', 1)
    ),
    new.raw_user_meta_data ->> 'avatar_url'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create trigger profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Organizations (tenant boundary)
-- ---------------------------------------------------------------------------

create table if not exists public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 2 and 80),
  slug text not null unique check (slug ~ '^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$'),
  plan text not null default 'free' check (plan in ('free', 'pro', 'team')),
  created_by uuid not null references auth.users (id) on delete restrict,
  settings jsonb not null default '{}'::jsonb check (jsonb_typeof(settings) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger organizations_updated_at
  before update on public.organizations
  for each row execute function public.set_updated_at();

create table if not exists public.org_members (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'admin', 'member', 'viewer')),
  status text not null default 'active' check (status in ('active', 'suspended')),
  invited_by uuid references auth.users (id) on delete set null,
  joined_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (org_id, user_id)
);

create index if not exists org_members_user_idx on public.org_members (user_id);
create index if not exists org_members_org_idx on public.org_members (org_id);

create table if not exists public.teams (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 80),
  description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (org_id, name)
);

create trigger teams_updated_at
  before update on public.teams
  for each row execute function public.set_updated_at();

create table if not exists public.team_members (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  team_id uuid not null references public.teams (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null default 'member' check (role in ('lead', 'member', 'viewer')),
  created_at timestamptz not null default now(),
  unique (team_id, user_id)
);

create table if not exists public.invitations (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  email text not null check (position('@' in email) > 1),
  role text not null default 'member' check (role in ('admin', 'member', 'viewer')),
  token_hash text not null unique,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'revoked', 'expired')),
  invited_by uuid references auth.users (id) on delete set null,
  expires_at timestamptz not null,
  accepted_at timestamptz,
  created_at timestamptz not null default now()
);

create unique index if not exists invitations_pending_email_idx
  on public.invitations (org_id, lower(email))
  where status = 'pending';

-- ---------------------------------------------------------------------------
-- Authorization helpers (security definer avoids recursive RLS)
-- ---------------------------------------------------------------------------

create or replace function public.is_org_member(target_org uuid)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.org_members m
    where m.org_id = target_org
      and m.user_id = auth.uid()
      and m.status = 'active'
  );
$$;

create or replace function public.has_org_role(target_org uuid, roles text[])
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.org_members m
    where m.org_id = target_org
      and m.user_id = auth.uid()
      and m.status = 'active'
      and m.role = any (roles)
  );
$$;

create or replace function public.org_role(target_org uuid)
returns text
language sql stable security definer
set search_path = public
as $$
  select m.role
  from public.org_members m
  where m.org_id = target_org
    and m.user_id = auth.uid()
    and m.status = 'active'
  limit 1;
$$;

create or replace function public.shares_org_with(target_user uuid)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.org_members me
    join public.org_members them on them.org_id = me.org_id
    where me.user_id = auth.uid()
      and me.status = 'active'
      and them.user_id = target_user
      and them.status = 'active'
  );
$$;

revoke execute on function public.is_org_member(uuid) from public, anon;
revoke execute on function public.has_org_role(uuid, text[]) from public, anon;
revoke execute on function public.org_role(uuid) from public, anon;
revoke execute on function public.shares_org_with(uuid) from public, anon;
grant execute on function public.is_org_member(uuid) to authenticated, service_role;
grant execute on function public.has_org_role(uuid, text[]) to authenticated, service_role;
grant execute on function public.org_role(uuid) to authenticated, service_role;
grant execute on function public.shares_org_with(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Policies
-- ---------------------------------------------------------------------------

drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles
  for select using (id = auth.uid() or public.shares_org_with(id));

drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles
  for update using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists organizations_select on public.organizations;
create policy organizations_select on public.organizations
  for select using (public.is_org_member(id));

drop policy if exists organizations_update on public.organizations;
create policy organizations_update on public.organizations
  for update using (public.has_org_role(id, array['owner', 'admin']))
  with check (public.has_org_role(id, array['owner', 'admin']));

drop policy if exists org_members_select on public.org_members;
create policy org_members_select on public.org_members
  for select using (public.is_org_member(org_id));

drop policy if exists org_members_update on public.org_members;
create policy org_members_update on public.org_members
  for update using (public.has_org_role(org_id, array['owner', 'admin']))
  with check (public.has_org_role(org_id, array['owner', 'admin']));

drop policy if exists org_members_delete on public.org_members;
create policy org_members_delete on public.org_members
  for delete using (
    user_id = auth.uid()
    or public.has_org_role(org_id, array['owner', 'admin'])
  );

drop policy if exists teams_select on public.teams;
create policy teams_select on public.teams
  for select using (public.is_org_member(org_id));

drop policy if exists teams_write on public.teams;
create policy teams_write on public.teams
  for all using (public.has_org_role(org_id, array['owner', 'admin', 'member']))
  with check (public.has_org_role(org_id, array['owner', 'admin', 'member']));

drop policy if exists team_members_select on public.team_members;
create policy team_members_select on public.team_members
  for select using (public.is_org_member(org_id));

drop policy if exists team_members_write on public.team_members;
create policy team_members_write on public.team_members
  for all using (public.has_org_role(org_id, array['owner', 'admin']))
  with check (public.has_org_role(org_id, array['owner', 'admin']));

drop policy if exists invitations_select on public.invitations;
create policy invitations_select on public.invitations
  for select using (public.has_org_role(org_id, array['owner', 'admin']));

drop policy if exists invitations_write on public.invitations;
create policy invitations_write on public.invitations
  for all using (public.has_org_role(org_id, array['owner', 'admin']))
  with check (public.has_org_role(org_id, array['owner', 'admin']));

-- ---------------------------------------------------------------------------
-- RPCs for flows that must span tables
-- ---------------------------------------------------------------------------

create or replace function public.create_organization(p_name text, p_slug text)
returns uuid
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid uuid := auth.uid();
  v_org uuid;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;

  if p_slug !~ '^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$' then
    raise exception 'invalid slug' using errcode = '22023';
  end if;

  insert into public.organizations (name, slug, created_by)
  values (trim(p_name), lower(p_slug), v_uid)
  returning id into v_org;

  insert into public.org_members (org_id, user_id, role, status)
  values (v_org, v_uid, 'owner', 'active');

  return v_org;
end;
$$;

create or replace function public.preview_invitation(p_token text)
returns table (org_id uuid, org_name text, email text, role text, expires_at timestamptz)
language sql stable security definer
set search_path = public, extensions
as $$
  select i.org_id, o.name, i.email, i.role, i.expires_at
  from public.invitations i
  join public.organizations o on o.id = i.org_id
  where i.token_hash = encode(digest(p_token, 'sha256'), 'hex')
    and i.status = 'pending'
  limit 1;
$$;

create or replace function public.accept_invitation(p_token text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
  v_inv public.invitations;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;

  select * into v_inv
  from public.invitations
  where token_hash = encode(digest(p_token, 'sha256'), 'hex')
    and status = 'pending'
  for update;

  if not found then
    raise exception 'invitation not found' using errcode = 'P0002';
  end if;

  if v_inv.expires_at < now() then
    update public.invitations set status = 'expired' where id = v_inv.id;
    raise exception 'invitation expired' using errcode = '22023';
  end if;

  if lower(v_inv.email) <> v_email then
    raise exception 'invitation email does not match the signed-in user' using errcode = '42501';
  end if;

  insert into public.org_members (org_id, user_id, role, status, invited_by)
  values (v_inv.org_id, v_uid, v_inv.role, 'active', v_inv.invited_by)
  on conflict (org_id, user_id) do update
    set status = 'active', role = excluded.role;

  update public.invitations
  set status = 'accepted', accepted_at = now()
  where id = v_inv.id;

  return v_inv.org_id;
end;
$$;

revoke execute on function public.create_organization(text, text) from public, anon;
revoke execute on function public.preview_invitation(text) from public;
revoke execute on function public.accept_invitation(text) from public, anon;
grant execute on function public.create_organization(text, text) to authenticated;
grant execute on function public.preview_invitation(text) to anon, authenticated;
grant execute on function public.accept_invitation(text) to authenticated;


-- Privilege and entitlement boundaries: role changes, invitations, and plan
-- changes are API/service-role operations so they can be checked and audited.

drop policy if exists org_members_update on public.org_members;
drop policy if exists invitations_write on public.invitations;
drop policy if exists organizations_update on public.organizations;


create or replace function public.protect_last_owner()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if old.role = 'owner' and (new.role <> 'owner' or new.status <> 'active') then
    if not exists (
      select 1
      from public.org_members
      where org_id = old.org_id
        and role = 'owner'
        and status = 'active'
        and user_id <> old.user_id
    ) then
      raise exception 'organization must keep at least one active owner' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists org_members_protect_owner on public.org_members;
create trigger org_members_protect_owner
  before update on public.org_members
  for each row execute function public.protect_last_owner();

-- Owners must transfer ownership instead of deleting their own membership.
-- Privileged removal goes through the API, which checks the last owner.
drop policy if exists org_members_delete on public.org_members;
create policy org_members_delete on public.org_members
  for delete using (
    role <> 'owner'
    and (
      user_id = auth.uid()
      or public.has_org_role(org_id, array['owner', 'admin'])
    )
  );


-- Enable row level security on the tenancy tables.
--
-- The policies for these tables were defined in 0002/0012/0014, but RLS was
-- never enabled, so Postgres ignored them and the tables were readable and
-- writable by any client holding the anon key. Enabling it here activates the
-- existing policies (and the 0014 drops that intentionally removed direct
-- write access for roles, invitations, and plan changes).
--
-- `profiles` already enables RLS in 0002. Service-role and SECURITY DEFINER
-- RPCs (create_organization, preview_invitation, accept_invitation) bypass
-- RLS and continue to work.
alter table public.organizations enable row level security;
alter table public.org_members enable row level security;
alter table public.teams enable row level security;
alter table public.team_members enable row level security;
alter table public.invitations enable row level security;
