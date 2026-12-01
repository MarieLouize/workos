-- Expose the WorkOS app schema through PostgREST.
-- Public remains the compatibility/default schema for identity and platform APIs.
alter role authenticator set pgrst.db_schemas = 'public, workos, cadence, learning, graphql_public';
notify pgrst, 'reload config';
notify pgrst, 'reload schema';
