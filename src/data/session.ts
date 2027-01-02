import 'server-only';

import { cache } from 'react';
import { deny } from '@timber-js/app/server';
import type {
  AccountDeletionResult,
  AccountProfile,
  SessionNavigation,
  SessionNavigationResult,
  UsernameChangeResult,
} from '@/domain/account';
import { newTypeId } from '@/domain/typeid';
import {
  CSRF_HEADER,
  USER_SERVICE_TIMEOUT_MS,
  USER_SERVICE_URL,
  userServiceRoutingHeaders,
  webOrigin,
} from '@/lib/session/config';
import { sessionReturnSearchParams } from '@/lib/searchParams/sessionSearchParams';
import { csrfCookie, sessionCookie } from '@/lib/session/sessionCookie';
import { setCookieValue } from '@/lib/session/setCookieValue';

/**
 * The signed-in user's account, from the Relisten User Service. Per-user data, so
 * nothing here goes through `defineResource`/timber's cache: React `cache` dedupes
 * within one request only.
 */

export class UserServiceError extends Error {
  constructor(
    readonly status: number,
    readonly path: string
  ) {
    super(`User Service ${path} responded ${status}`);
  }
}

/**
 * The User Service couldn't answer: unreachable or timed out (fetch rejects) or
 * failing (5xx). Not a refusal (4xx), which means something about the request.
 */
export function isUserServiceOutage(err: unknown): boolean {
  if (err instanceof UserServiceError) return err.status >= 500;
  return (
    err instanceof TypeError ||
    (err instanceof DOMException && (err.name === 'TimeoutError' || err.name === 'AbortError'))
  );
}

/** Thrown when the User Service is down/erroring for a request that carries a session cookie. */
class SessionUnavailableError extends Error {
  constructor(cause: unknown) {
    super('The account service is temporarily unavailable.', { cause });
    this.name = 'SessionUnavailableError';
  }
}

/**
 * For a page's getCurrentUser().catch: an account service outage is a 503, shown
 * in the page's own layout ((content)/503.tsx, with Try Again), not the root
 * error page outside the shell. Anything else is rethrown as it was.
 */
export function denyIfSessionUnavailable(err: unknown): never {
  if (err instanceof SessionUnavailableError) {
    deny(503, { dangerouslyPassData: { title: 'Your account isn’t available right now' } });
  }
  throw err;
}

/**
 * Forward the browser's session cookies to the User Service. Never cached; times out.
 * `csrf` replaces the browser's CSRF cookie: the one the token endpoint just issued.
 */
export async function userServiceFetch(
  path: string,
  init: RequestInit = {},
  csrf: string | null = csrfCookie.get()
): Promise<Response> {
  const cookie = [
    [sessionCookie.name, sessionCookie.get()],
    [csrfCookie.name, csrf],
  ]
    .filter(([, value]) => value !== null)
    .map(([name, value]) => `${name}=${value}`)
    .join('; ');

  const origin = webOrigin();
  const headers = new Headers(init.headers);
  for (const [name, value] of Object.entries(userServiceRoutingHeaders())) headers.set(name, value);
  headers.set('accept', 'application/json');
  if (cookie) headers.set('cookie', cookie);
  // Cookie-authenticated unsafe requests must carry the exact web origin.
  if (init.method && init.method !== 'GET') headers.set('origin', origin);

  // A caller's own signal (a shorter budget) can abort it sooner.
  const timeout = AbortSignal.timeout(USER_SERVICE_TIMEOUT_MS);
  return fetch(`${USER_SERVICE_URL}${path}`, {
    ...init,
    headers,
    cache: 'no-store',
    signal: init.signal ? AbortSignal.any([init.signal, timeout]) : timeout,
  });
}

/**
 * A User Service GET sent without the browser's cookies, so its answer is the
 * same for everyone and safe to cache across visitors. Never cached itself;
 * times out (a caller's `signal`, a shorter budget, can abort it sooner).
 */
export function publicUserServiceFetch(
  path: string,
  { signal }: { signal?: AbortSignal } = {}
): Promise<Response> {
  const timeout = AbortSignal.timeout(USER_SERVICE_TIMEOUT_MS);
  return fetch(`${USER_SERVICE_URL}${path}`, {
    headers: { accept: 'application/json', ...userServiceRoutingHeaders() },
    cache: 'no-store',
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  });
}

async function json<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await userServiceFetch(path, init);
  if (!res.ok) throw new UserServiceError(res.status, path);
  return (await res.json()) as T;
}

// Keyed on the token so a cookie the request itself replaces gets a fresh lookup.
const userForSession = cache(async (_token: string): Promise<AccountProfile | null> => {
  try {
    return await json<AccountProfile>('/api/user/v1/me');
  } catch (err) {
    if (err instanceof UserServiceError && err.status === 401) return null;
    console.error('[session] /api/user/v1/me failed', err);
    throw new SessionUnavailableError(err);
  }
});

/**
 * The signed-in user for this request, or null when there is no (valid) session.
 * Throws SessionUnavailableError on outages rather than pretending the user is
 * signed out: pages catch it with denyIfSessionUnavailable.
 */
export async function getCurrentUser(): Promise<AccountProfile | null> {
  const token = sessionCookie.get();
  return token ? userForSession(token) : null;
}

/** The outcome of a failed call. On `expired` the dead session cookies are dropped. */
function failed(status: number, path: string): SessionNavigationResult {
  if (status === 401) {
    clearSessionCookies();
    return { kind: 'expired' };
  }
  console.error(`[session] ${path} responded ${status}`);
  return { kind: status === 403 ? 'rejected' : 'unavailable' };
}

/**
 * Call only after verifying the incoming origin. The returned function reuses the
 * token and antiforgery cookie for each attempt at the same mutation.
 * Return the refusal itself if token issuance fails, before any write was attempted.
 *
 * The antiforgery cookie lasts a browser session while the web session cookie
 * persists, so after a browser restart the User Service mints a fresh one with the
 * token. It goes straight into the call, never to the browser: no cookie from these
 * responses, or from anything between us and the User Service, reaches the browser.
 */
export async function prepareCsrfRequest(path: string, init: RequestInit) {
  const csrf = await userServiceFetch('/api/user/v1/csrf', { redirect: 'error' });
  if (!csrf.ok) return csrf;
  const { request_token } = await csrf.json();
  if (!request_token || typeof request_token !== 'string') throw new Error('Missing CSRF token');
  const csrfValue = setCookieValue(csrf.headers, csrfCookie.name) ?? csrfCookie.get();
  const headers = new Headers(init.headers);
  headers.set(CSRF_HEADER, request_token);
  return () => userServiceFetch(path, { ...init, headers, redirect: 'error' }, csrfValue);
}

async function csrfFetch(path: string, init: RequestInit): Promise<Response> {
  const request = await prepareCsrfRequest(path, init);
  return typeof request === 'function' ? request() : request;
}

/** Drop the session and CSRF cookies: the session has ended, one way or another. */
function clearSessionCookies() {
  sessionCookie.delete();
  csrfCookie.delete();
}

/**
 * POST a session-ending call (sign-out, switch account). Never throws: every
 * outcome is a result. The User Service clears the session and CSRF cookies on
 * success; we clear them ourselves rather than relay its Set-Cookie headers.
 */
async function endSession(path: string): Promise<SessionNavigationResult> {
  try {
    const res = await csrfFetch(path, { method: 'POST' });
    if (!res.ok) return failed(res.status, path);
    const { navigation_url } = (await res.json()) as SessionNavigation;
    clearSessionCookies();
    return { kind: 'navigate', url: navigation_url };
  } catch (err) {
    console.error(`[session] ${path} failed`, err);
    return { kind: 'unavailable' };
  }
}

export const logoutSession = () => endSession('/auth/session/logout');

export const switchAccountSession = (returnTo: string) =>
  endSession(
    sessionReturnSearchParams.href('/auth/session/switch-account', { return_to: returnTo })
  );

/** A refused account call's RFC 7807 body: `code` names the reason (AccountErrorCodes). */
type AccountProblem = { code?: string; retry_at?: string | null };

/**
 * Rename, or keep the generated name by sending it back (`username` = the current
 * one), which marks it reviewed without starting the 30-day cooldown.
 * `expectedVersion` is the profile's username_version. Never throws.
 */
export async function changeUsername(
  expectedVersion: number,
  username: string
): Promise<UsernameChangeResult> {
  const path = '/api/user/v1/me';
  try {
    const res = await csrfFetch(path, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        contract_version: 1,
        command_id: newTypeId('command'),
        expected_username_version: expectedVersion,
        username,
      }),
    });
    if (res.ok)
      return { kind: 'changed', username: ((await res.json()) as AccountProfile).username };
    if (res.status === 401) {
      clearSessionCookies();
      return { kind: 'expired' };
    }
    if (res.status === 403) return { kind: 'forbidden' };
    const problem = (await res.json().catch(() => ({}))) as AccountProblem;
    switch (problem.code) {
      case 'invalid_username':
        return { kind: 'invalid' };
      case 'username_unavailable':
        return { kind: 'taken' };
      case 'username_change_too_soon':
        return { kind: 'too-soon', retryAt: problem.retry_at ?? null };
      case 'username_version_stale':
        return { kind: 'stale' };
    }
    console.error(`[session] ${path} responded ${res.status}`, problem.code);
    return { kind: 'unavailable' };
  } catch (err) {
    console.error(`[session] ${path} failed`, err);
    return { kind: 'unavailable' };
  }
}

/**
 * Ask the User Service to delete the account. It is deleted in the background;
 * the session ends now, so its cookies are dropped. Never throws.
 */
export async function deleteAccount(): Promise<AccountDeletionResult> {
  const path = '/api/user/v1/account-deletions';
  try {
    // An empty JSON body: no Apple code to revoke with, which the User Service allows.
    const res = await csrfFetch(path, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{}',
    });
    if (res.ok) {
      clearSessionCookies();
      return { kind: 'deleting' };
    }
    // Already deleting, or the session is gone.
    if (res.status === 401) {
      clearSessionCookies();
      return { kind: 'expired' };
    }
    if (res.status === 403) return { kind: 'forbidden' };
    console.error(`[session] ${path} responded ${res.status}`, await res.text().catch(() => ''));
    return { kind: 'unavailable' };
  } catch (err) {
    console.error(`[session] ${path} failed`, err);
    return { kind: 'unavailable' };
  }
}
