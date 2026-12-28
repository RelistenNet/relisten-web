import { API_DOMAIN, SERVER_API_DOMAIN } from '@/lib/constants';

// Timber holds the page until its shell resolves. Bound even requests without a caller deadline.
const API_TIMEOUT_MS = 10_000;

// Generated calls and keepalive plays share the same v4 transport. The browser
// key comes from the document so one build can run on multiple deployments.
export async function fetchCatalog(path: string, init: RequestInit = {}): Promise<Response> {
  const server = typeof window === 'undefined';
  const origin = server ? SERVER_API_DOMAIN : API_DOMAIN;
  const base = new URL(origin);
  const url = new URL(path, base);
  if (url.origin !== base.origin || !url.pathname.startsWith('/api/v4/')) {
    throw new Error('Expected a v4 catalog request');
  }

  const key = server
    ? process.env.RELISTEN_SERVER_CLIENT_KEY
    : document.documentElement.dataset.relistenClientKey;
  const headers = new Headers(init.headers);
  if (key) headers.set('X-Relisten-Client-Key', key);
  const timeout = AbortSignal.timeout(API_TIMEOUT_MS);
  const signal = init.signal ? AbortSignal.any([init.signal, timeout]) : timeout;
  return fetch(url.href, { ...init, headers, signal, redirect: 'error' });
}
