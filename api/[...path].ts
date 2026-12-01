import type { IncomingMessage, ServerResponse } from 'node:http';
import { createApp } from '../apps/api/src/server';

const app = createApp();

export default function handler(req: IncomingMessage, res: ServerResponse) {
  const url = req.url ?? '/';
  if (url === '/api') req.url = '/';
  else if (url.startsWith('/api/')) req.url = url.slice(4);
  return app(req as never, res as never);
}
