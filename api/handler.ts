import type { IncomingMessage, ServerResponse } from 'node:http';
import { createApp } from '../apps/api/src/server.js';

const app = createApp();

export default function handler(req: IncomingMessage, res: ServerResponse) {
  const parsed = new URL(req.url ?? '/', 'http://localhost');
  const path = parsed.searchParams.get('path') ?? '';
  const params = new URLSearchParams(parsed.searchParams);
  params.delete('path');

  const target = path ? `/${path.replace(/^\/+/, '')}` : '/';
  const search = params.toString();
  req.url = search ? `${target}${target.includes('?') ? '&' : '?'}${search}` : target;

  return app(req as never, res as never);
}
