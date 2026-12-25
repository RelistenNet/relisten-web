import { afterEach, expect, it, vi } from 'vitest';
import { relistenFetch } from './fetcher';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it('identifies server reads without replacing validators or mutating caller headers', async () => {
  vi.stubEnv('RELISTEN_SERVER_CLIENT_KEY', 'server-test');
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(null, { status: 304 }))
  );
  const headers = new Headers({ 'If-None-Match': '"v1"' });
  const result = await relistenFetch('/api/v4/artists', { headers });
  expect(result).toMatchObject({ status: 304, data: null });
  const init = vi.mocked(fetch).mock.calls[0]?.[1];
  const sent = new Headers(init?.headers);
  expect(sent.get('X-Relisten-Client-Key')).toBe('server-test');
  expect(sent.get('If-None-Match')).toBe('"v1"');
  expect(headers.has('X-Relisten-Client-Key')).toBe(false);
  expect(init?.redirect).toBe('error');
});

it('never forwards a key outside the configured v4 catalog', async () => {
  vi.stubEnv('RELISTEN_SERVER_CLIENT_KEY', 'server-test');
  vi.stubGlobal('fetch', vi.fn());
  await expect(relistenFetch('//other.example/api/v4/artists')).rejects.toThrow('v4 catalog');
  await expect(relistenFetch('/api/v4/../v3/artists')).rejects.toThrow('v4 catalog');
  expect(fetch).not.toHaveBeenCalled();
});

it('leaves browser requests unkeyed on deployments without a public key', async () => {
  vi.stubEnv('RELISTEN_SERVER_CLIENT_KEY', 'server-test');
  vi.stubGlobal('window', {});
  vi.stubGlobal('document', { documentElement: { dataset: {} } });
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response('[]'))
  );
  await relistenFetch('/api/v4/artists');
  const [url, init] = vi.mocked(fetch).mock.calls[0] ?? [];
  expect(url).toBe('https://api.relisten.net/api/v4/artists');
  expect(new Headers(init?.headers).has('X-Relisten-Client-Key')).toBe(false);
});
