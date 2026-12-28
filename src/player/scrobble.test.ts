import { afterEach, describe, expect, it, vi } from 'vitest';
import { scrobblePlay } from './scrobble';

const sent = () => JSON.parse(String(vi.mocked(fetch).mock.calls[0]?.[1]?.body));

describe('scrobblePlay', () => {
  afterEach(() => vi.unstubAllGlobals());
  const stub = () =>
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(new Response()))
    );

  it('sends the playlist a play started from', async () => {
    stub();
    vi.stubGlobal('window', {});
    vi.stubGlobal('document', {
      documentElement: { dataset: { relistenClientKey: 'browser-test' } },
    });
    await scrobblePlay('track_1', 'playlist_2xxbrj4z66fx0a0mk8paz6em6v');
    const [url, init] = vi.mocked(fetch).mock.calls[0] ?? [];
    expect(url).toBe('https://api.relisten.net/api/v4/live/play');
    expect(init).toMatchObject({ method: 'POST', keepalive: true, redirect: 'error' });
    const headers = new Headers(init?.headers);
    expect(headers.get('X-Relisten-Client-Key')).toBe('browser-test');
    expect(headers.get('Content-Type')).toBe('application/json');
    expect(sent()).toEqual({
      track_id: 'track_1',
      app_type: 'web',
      playlist_id: 'playlist_2xxbrj4z66fx0a0mk8paz6em6v',
    });
  });

  it('drops a playlist id the endpoint would refuse the play for', async () => {
    stub();
    await scrobblePlay('track_1', 'dd8fe8bea16ae7c88051fce53919a92d'); // a share code, not an id
    expect(sent()).toEqual({ track_id: 'track_1', app_type: 'web' });
  });
});

describe('signed-in plays', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  const track = 'track_6aaf982021nrst0m68ew1djerc';
  const playlist = 'playlist_019b3ck260frf8scc8n2g53rrq';
  const entry = 'playlist_entry_019b3ck260frf8scc8n2g53rrs';
  const csrf = () => Response.json({ request_token: 'session-token' });

  function session() {
    vi.stubGlobal('window', {});
    vi.stubGlobal('document', { documentElement: { dataset: { relistenSession: '1' } } });
    const send = vi.fn<typeof fetch>();
    vi.stubGlobal('fetch', send);
    return send;
  }

  it('credits one account play even if the first upload loses its reply', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const now = Date.now();
    const send = session()
      .mockResolvedValueOnce(csrf())
      .mockRejectedValueOnce(new TypeError('lost reply'))
      .mockResolvedValueOnce(Response.json({ results: [{ status: 'duplicate' }] }));

    await scrobblePlay(track, playlist, { startedAt: now - 8000, entryId: entry, duration: 252.5 });

    expect(send.mock.calls.map(([url]) => url)).toEqual([
      '/api/user/v1/csrf',
      '/v1/history/plays:batch',
      '/v1/history/plays:batch',
    ]);
    const [, first, retry] = send.mock.calls;
    expect(first[1]).toMatchObject({ method: 'POST', keepalive: true, credentials: 'same-origin' });
    expect(new Headers(first[1]?.headers).get('X-Relisten-CSRF')).toBe('session-token');
    expect(JSON.parse(String(first[1]?.body))).toEqual({
      contract_version: 1,
      plays: [
        {
          play_id: expect.stringMatching(/^play_[0-7][0-9a-hjkmnp-tv-z]{25}$/),
          track_id: track,
          app_type: 2,
          offline: false,
          origin: 'live',
          qualified_at: new Date(now).toISOString(),
          started_at: new Date(now - 8000).toISOString(),
          playlist_id: playlist,
          playlist_entry_id: entry,
          catalog_duration_ms: 252500,
        },
      ],
    });
    expect(retry[1]?.body).toBe(first[1]?.body);
    expect(retry[1]?.headers).toEqual(first[1]?.headers);
  });

  it('reports an expired session as a guest when the token request returns 401', async () => {
    const send = session()
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(new Response());
    await scrobblePlay(track);
    expect(send.mock.calls.map(([url]) => url)).toEqual([
      '/api/user/v1/csrf',
      'https://api.relisten.net/api/v4/live/play',
    ]);
  });

  it('never resubmits under a different session or anonymously after a rejected upload', async () => {
    const send = session()
      .mockResolvedValueOnce(csrf())
      .mockResolvedValueOnce(new Response(null, { status: 403 }));
    await scrobblePlay(track);
    expect(send.mock.calls.map(([url]) => url)).toEqual([
      '/api/user/v1/csrf',
      '/v1/history/plays:batch',
    ]);
  });
});
