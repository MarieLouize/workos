import { getSupabase } from '@/lib/supabase/client';

export interface ApiError {
  code: string;
  message: string;
  issues?: unknown;
}

function apiBase(): string {
  const configured = import.meta.env.VITE_API_URL as string | undefined;
  return configured?.replace(/\/$/, '') || '/api';
}

export class ApiRequestError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly issues?: unknown,
  ) {
    super(message);
    this.name = 'ApiRequestError';
  }
}

export async function apiFetch<T>(
  path: string,
  init: RequestInit = {},
  orgId?: string,
): Promise<T> {
  const supabase = getSupabase();
  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session) throw new ApiRequestError(401, 'unauthorized', 'Sign in to continue');

  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${session.access_token}`);
  if (init.body !== undefined) headers.set('Content-Type', 'application/json');
  if (orgId) headers.set('X-Org-Id', orgId);

  const response = await fetch(`${apiBase()}${path}`, { ...init, headers });
  const contentType = response.headers.get('content-type') ?? '';

  if (!contentType.includes('application/json')) {
    const preview = (await response.text().catch(() => '')).slice(0, 200);
    throw new ApiRequestError(
      response.status,
      'invalid_response',
      `Expected JSON from the API but received ${contentType || 'an unknown content type'}${preview ? `: ${preview}` : ''}`,
    );
  }

  const body = (await response.json().catch(() => null)) as (T & ApiError) | null;

  if (!response.ok) {
    throw new ApiRequestError(
      response.status,
      body?.code ?? 'request_failed',
      body?.message ?? `Request failed (${response.status})`,
      body?.issues,
    );
  }

  if (body === null) {
    throw new ApiRequestError(response.status, 'invalid_response', 'The API returned an empty response');
  }

  return body as T;
}

export async function apiDownload(path: string, orgId: string, filename: string): Promise<void> {
  const supabase = getSupabase();
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) throw new ApiRequestError(401, 'unauthorized', 'Sign in to continue');

  const response = await fetch(`${apiBase()}${path}`, {
    headers: {
      Authorization: `Bearer ${session.access_token}`,
      'X-Org-Id': orgId,
    },
  });

  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as ApiError | null;
    throw new ApiRequestError(
      response.status,
      body?.code ?? 'download_failed',
      body?.message ?? `Download failed (${response.status})`,
    );
  }

  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
