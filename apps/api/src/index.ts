import './websocket.js';
import { config as loadEnv } from 'dotenv';
import { resolve } from 'node:path';
import { createApp } from './server.js';
import { env } from './env.js';

loadEnv({ path: [resolve(process.cwd(), '.env'), resolve(process.cwd(), '../../.env')] });

const app = createApp();
const port = env().PORT;

const server = app.listen(port, () => {
  console.log(`[api] listening on http://localhost:${port}`);
});

function shutdown(signal: string) {
  console.log(`[api] ${signal} received, shutting down`);
  server.close(() => process.exit(0));
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
