-- Phase 4: atomic usage increments, last-owner protection, safer member removal.

create or replace function public.increment_usage(
  p_org uuid,
  p_scrapes integer default 0,
  p_generations integer default 0,
  p_tokens integer default 0
)
returns public.usage_counters
language plpgsql
security definer
set search_path = public
as $$
declare
  v_period date := date_trunc('month', timezone('utc', now()))::date;
  v_row public.usage_counters;
begin
  insert into public.usage_counters (org_id, period_start)
  values (p_org, v_period)
  on conflict (org_id, period_start) do update
    set scrapes = public.usage_counters.scrapes + greatest(0, p_scrapes),
        generations = public.usage_counters.generations + greatest(0, p_generations),
        tokens = public.usage_counters.tokens + greatest(0, p_tokens),
        updated_at = now()
  returning * into v_row;

  return v_row;
end;
$$;

revoke execute on function public.increment_usage(uuid, integer, integer, integer) from public, anon, authenticated;
grant execute on function public.increment_usage(uuid, integer, integer, integer) to service_role;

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
