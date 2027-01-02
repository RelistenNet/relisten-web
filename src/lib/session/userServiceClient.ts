// The browser's line to the User Service, same origin (docs/browser-session.md).
// The relisten.net ingress, the preview gateway and the dev session server route
// its paths; the session and CSRF cookies are origin-bound and ride along. Writes
// carry the CSRF token in X-Relisten-CSRF.
//
// Every request has a timeout. A write that fails in transit (or on a 5xx) is
// retried with the same body: callers send writes whose IDs make a retry
// idempotent (the server replays its receipts), so it's never applied twice.
//
// Each write fetches its CSRF token first, so nothing is cached for the page's
// life (a sign-out or a switch of account can't leave a stale one). That's a
// request more per write; if it shows up as slow, caching it is the fix.

const TIMEOUT_MS = 10_000;
/** Tries per write: the first, then retries after a network error or a 5xx. */
const ATTEMPTS = 3;

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export type UserServiceClient = {
  /** A GET, its JSON answer. A refusal throws `errorFor`'s error; the network, `unavailable`'s. */
  read<T>(path: string): Promise<T>;
  /** A write, retried in transit up to `tries` times, its JSON answer (undefined for a 204). */
  write<T>(path: string, body: unknown, options?: { method?: string; tries?: number }): Promise<T>;
};

export function createUserServiceClient<E extends Error>({
  // Looked up per call, so a page that swaps fetch (tests, instrumentation) is honored.
  fetch: doFetch = (input, init) => globalThis.fetch(input, init),
  origin = '',
  errorFor,
  unavailable,
}: {
  fetch?: typeof globalThis.fetch;
  /** For tests; the browser uses its own origin. */
  origin?: string;
  /** The error for a refusal (a 4xx, or the CSRF endpoint's). */
  errorFor: (res: Response) => Promise<E>;
  /** The error once the network, a timeout or the server has failed every try. */
  unavailable: (status?: number) => E;
}): UserServiceClient {
  // Carries a refusal out of attempt's try, past the catch that turns anything else into transit.
  class Refused {
    constructor(readonly error: E) {}
  }

  const request = (path: string, init: RequestInit = {}) =>
    doFetch(`${origin}${path}`, {
      ...init,
      credentials: 'same-origin',
      cache: 'no-store',
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { accept: 'application/json', ...init.headers },
    });

  async function read<T>(path: string): Promise<T> {
    let res: Response;
    try {
      res = await request(path);
    } catch {
      throw unavailable();
    }
    if (!res.ok) throw await errorFor(res);
    return (await res.json()) as T;
  }

  /**
   * One try at a write: a CSRF token, then the write with it, then its answer read
   * in full. A refusal (a 4xx, or the token's) throws; anything that failed on the
   * way (the network, a timeout, a 5xx, a body cut off) is `transit`, to retry
   * with the same request: its IDs make that safe.
   */
  async function attempt(
    path: string,
    body: unknown,
    method: string
  ): Promise<{ kind: 'ok'; body: unknown } | { kind: 'transit'; status?: number }> {
    try {
      const csrf = await request('/api/user/v1/csrf');
      // The token's endpoint failing on the way (a 5xx) is retried like the write;
      // its refusal (signed out) isn't.
      if (csrf.status >= 500) return { kind: 'transit', status: csrf.status };
      if (!csrf.ok) throw new Refused(await errorFor(csrf));
      const { request_token } = (await csrf.json()) as { request_token: string };
      const res = await request(path, {
        method,
        headers:
          body === undefined
            ? { 'x-relisten-csrf': request_token }
            : { 'content-type': 'application/json', 'x-relisten-csrf': request_token },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      if (res.status >= 500) return { kind: 'transit', status: res.status };
      if (!res.ok) throw new Refused(await errorFor(res));
      return { kind: 'ok', body: res.status === 204 ? undefined : await res.json() };
    } catch (err) {
      if (err instanceof Refused) throw err.error;
      return { kind: 'transit' };
    }
  }

  async function write<T>(
    path: string,
    body: unknown,
    { method = 'POST', tries = ATTEMPTS }: { method?: string; tries?: number } = {}
  ): Promise<T> {
    for (let n = 1; ; n++) {
      const result = await attempt(path, body, method);
      if (result.kind === 'ok') return result.body as T;
      if (n >= tries) throw unavailable(result.status);
      await delay(300 * 2 ** (n - 1));
    }
  }

  return { read, write };
}
