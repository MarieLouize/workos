-- New tables created after 0100 are not covered by its blanket grants.
-- Grant the same access model used by the rest of the WorkOS schema.

grant select, insert, update, delete on workos.sync_schedule to authenticated, service_role;
grant select, insert, update, delete on workos.sync_runs to authenticated, service_role;

-- Keep future workos tables consistent with the platform rules.
alter default privileges in schema workos
  grant select, insert, update, delete on tables to authenticated, service_role;

notify pgrst, 'reload schema';
