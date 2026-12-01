import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Express } from 'express';

let appPromise: Promise<Express> | null = null;

function getApp(): Promise<Express> {
  if (!appPromise) {
    // @ts-expect-error built by `npm run build --workspace @workos/api`
    appPromise = import('../apps/api/dist/vercel.js').then((module) => module.default as Express);
  }
  return appPromise;
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  const parsed = new URL(req.url ?? '/', 'http://localhost');
  const path = parsed.searchParams.get('path') ?? '';
  const params = new URLSearchParams(parsed.searchParams);
  params.delete('path');

  const target = path ? `/${path.replace(/^\/+/, '')}` : '/';
  const search = params.toString();
  req.url = search ? `${target}${target.includes('?') ? '&' : '?'}${search}` : target;

  const app = await getApp();
  return app(req as never, res as never);
}
