import 'server-only';

const catalog = new URL(process.env.RELISTEN_API_URL || 'https://api.relisten.net');
const API_TIMEOUT_MS = 10_000;

/** Orval's v4 transport. Callers own caching and may set a shorter deadline. */
export async function relistenFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const url = new URL(path, catalog);
  if (url.origin !== catalog.origin || !url.pathname.startsWith('/api/v4/')) {
    throw new Error('Expected a v4 catalog request');
  }

  const headers = new Headers(init.headers);
  const key = process.env.RELISTEN_SERVER_CLIENT_KEY;
  if (key) headers.set('X-Relisten-Client-Key', key);
  const timeout = AbortSignal.timeout(API_TIMEOUT_MS);
  const signal = init.signal ? AbortSignal.any([init.signal, timeout]) : timeout;
  const res = await fetch(url.href, { ...init, headers, signal, redirect: 'error' });
  const body = [204, 205, 304].includes(res.status) ? null : await res.text();
  const data = body ? JSON.parse(body) : null;
  return { data, status: res.status, headers: res.headers } as T;
}

export class RelistenApiError extends Error {
  constructor(readonly status: number) {
    super(`Relisten API responded ${status}`);
  }
}

/** Statuses meaning "this doesn't exist (or no longer does)": 404, 410, and 422 for a malformed id. */
export const isMissingStatus = (status: number) =>
  status === 404 || status === 410 || status === 422;

/** Unwraps a generated call's 200 body, or throws RelistenApiError with the status. */
export async function unwrap<R extends { status: number; data: unknown }>(
  call: Promise<R>
): Promise<Extract<R, { status: 200 }>['data']> {
  const res = await call;
  if (res.status !== 200) throw new RelistenApiError(res.status);
  return res.data as Extract<R, { status: 200 }>['data'];
}
