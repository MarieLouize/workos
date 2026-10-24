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
  from public.search_profiles
  where org_id = new.org_id
    and active = true;

  if v_count >= v_limit then
    raise exception 'This plan allows % active search profiles', v_limit using errcode = '23514';
  end if;

  return new;
end;
$$;

drop trigger if exists search_profiles_active_limit on public.search_profiles;
create trigger search_profiles_active_limit
  before insert or update of active on public.search_profiles
  for each row execute function public.enforce_active_profile_limit();
