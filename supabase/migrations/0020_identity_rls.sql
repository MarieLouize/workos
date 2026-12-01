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
