import { config as loadEnv } from 'dotenv';
import { resolve } from 'node:path';
import { z } from 'zod';
import { createServiceClient, type TypedSupabaseClient } from '@workos/db';

loadEnv({ path: [resolve(process.cwd(), '.env'), resolve(process.cwd(), '../../.env')] });

const envSchema = z.object({
  SUPABASE_URL: z.string().url(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
  WORKER_POLL_MS: z.coerce.number().int().min(250).default(3000),
  WORKER_ID: z.string().default(`worker-${process.pid}`),
  SCHEDULER_ENABLED: z.enum(['true', 'false']).default('true').transform((value) => value === 'true'),
  SCHEDULER_POLL_MS: z.coerce.number().int().min(10_000).default(60_000),
  WORKER_ONESHOT: z.enum(['true', 'false']).default('false').transform((value) => value === 'true'),
  WORKER_IDLE_EXIT_MS: z.coerce.number().int().min(1_000).default(30_000),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  throw new Error(`Invalid worker environment: ${parsed.error.message}`);
}

export const config = parsed.data;

let client: TypedSupabaseClient | null = null;
export function db(): TypedSupabaseClient {
  if (!client) {
    client = createServiceClient(config.SUPABASE_URL, config.SUPABASE_SERVICE_ROLE_KEY);
  }
  return client;
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
