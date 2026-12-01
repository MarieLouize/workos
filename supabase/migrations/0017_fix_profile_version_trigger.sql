-- The initial version row references search_profiles, so it must run AFTER the
-- parent insert. Updates still need BEFORE UPDATE to increment the version.

drop trigger if exists a_search_profiles_version on public.search_profiles;
drop trigger if exists a_search_profiles_version_insert on public.search_profiles;
drop trigger if exists a_search_profiles_version_update on public.search_profiles;

create trigger a_search_profiles_version_insert
  after insert on public.search_profiles
  for each row execute function public.version_search_profile();

create trigger a_search_profiles_version_update
  before update on public.search_profiles
  for each row execute function public.version_search_profile();
