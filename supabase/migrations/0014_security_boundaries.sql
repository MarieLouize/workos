-- Privilege and entitlement boundaries: role changes, invitations, and plan
-- changes are API/service-role operations so they can be checked and audited.

drop policy if exists org_members_update on public.org_members;
drop policy if exists invitations_write on public.invitations;
drop policy if exists organizations_update on public.organizations;
