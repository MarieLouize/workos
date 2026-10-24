import { createServiceClient, createSupabaseClient, type TypedSupabaseClient } from '@workos/db';
import { env } from './env.js';

let service: TypedSupabaseClient | null = null;
let auth: TypedSupabaseClient | null = null;

/** Bypasses RLS. Only use after the user is authenticated and org membership is verified. */
export function serviceClient(): TypedSupabaseClient {
  if (!service) {
    const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = env();
    service = createServiceClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
  }
  return service;
}

/** Used only to verify access tokens. Never for data access. */
export function authClient(): TypedSupabaseClient {
  if (!auth) {
    const { SUPABASE_URL, SUPABASE_ANON_KEY } = env();
    auth = createSupabaseClient({ url: SUPABASE_URL, anonKey: SUPABASE_ANON_KEY });
  }
  return auth;
}
