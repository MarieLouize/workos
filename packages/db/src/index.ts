import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from './database.types.js';

export type TypedSupabaseClient = SupabaseClient<Database>;

export interface ClientOptions {
  url: string;
  anonKey: string;
  serviceRoleKey?: string;
  accessToken?: string;
}

export function createSupabaseClient(options: ClientOptions): TypedSupabaseClient {
  return createClient<Database>(options.url, options.anonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    global: options.accessToken
      ? { headers: { Authorization: `Bearer ${options.accessToken}` } }
      : undefined,
  });
}

/** Service-role client. Server only. Never import this module from the web app. */
export function createServiceClient(url: string, serviceRoleKey: string): TypedSupabaseClient {
  return createClient<Database>(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

export * from './database.types.js';
