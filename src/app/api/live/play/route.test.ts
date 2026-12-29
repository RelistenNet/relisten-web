import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { csrfCookie, sessionCookie } from '@/lib/session/sessionCookie';
import { webOrigin, USER_SERVICE_URL } from '@/lib/session/config';
import { POST } from './route';

const play = {
  play_id: 'play_019b3ck260frf8scc8n2g53rrq',
  track_id: 'track_6aaf982021nrst0m68ew1djerc',
  playlist_id: 'playlist_019b3ck260frf8scc8n2g53rrq',
  playlist_entry_id: 'playlist_entry_019b3ck260frf8scc8n2g53rrs',
  catalog_duration_ms: 252500,
  qualified_at: '2026-12-28T15:00:08.000Z',
  started_at: '2026-12-28T15:00:00.000Z',
};
const body = JSON.stringify(play);
const upload = USER_SERVICE_URL + '/api/user/v1/history/plays:batch';
const csrf = USER_SERVICE_URL + '/api/user/v1/csrf';
const send = vi.fn<typeof fetch>();
const token = () =>
  Response.json(
    { request_token: 'token' },
    { headers: { 'Set-Cookie': csrfCookie.name + '=fresh; Secure' } }
  );

function report(payload = body, origin = webOrigin(), contentType = 'application/json') {
  const req = new Request(new URL('/api/live/play', webOrigin()), {
    method: 'POST',
    headers: { origin, 'Content-Type': contentType },
    body: payload,
  });
  return POST({ req, headers: new Headers() });
}

beforeEach(() => {
  vi.stubGlobal('fetch', send.mockReset());
  vi.spyOn(sessionCookie, 'get').mockReturnValue('session');
  vi.spyOn(csrfCookie, 'get').mockReturnValue(null);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

it.each([
  [body, 'https://other.example', 'application/json', 403],
  [body, webOrigin(), 'text/plain', 415],
  [' '.repeat(4096) + body, webOrigin(), 'application/json', 400],
  [JSON.stringify({ ...play, track_id: 'invalid' }), webOrigin(), 'application/json', 400],
])(
  'rejects invalid reports before touching either service (%#)',
  async (payload, origin, type, status) => {
    expect((await report(payload, origin, type)).status).toBe(status);
    expect(send).not.toHaveBeenCalled();
  }
);

it.each(['missing', 'expired'])('credits one guest play for a %s session', async (session) => {
  vi.stubEnv('RELISTEN_SERVER_CLIENT_KEY', 'server-test');
  if (session === 'missing') vi.mocked(sessionCookie.get).mockReturnValue(null);
  else send.mockResolvedValueOnce(new Response(null, { status: 401 }));
  send.mockResolvedValueOnce(Response.json({}));
  expect((await report()).status).toBe(204);
  expect(send).toHaveBeenCalledTimes(session === 'missing' ? 1 : 2);
  const [url, init] = send.mock.calls[send.mock.calls.length - 1];
  expect(new URL(String(url)).pathname).toBe('/api/v4/live/play');
  const headers = new Headers(init?.headers);
  expect(headers.get('X-Relisten-Client-Key')).toBe('server-test');
  expect(headers.has('cookie')).toBe(false);
  expect(JSON.parse(String(init?.body))).toEqual({
    track_id: play.track_id,
    playlist_id: play.playlist_id,
    app_type: 'web',
  });
});

it('retries a lost account reply with the same play and session-bound token', async () => {
  send
    .mockResolvedValueOnce(token())
    .mockRejectedValueOnce(new TypeError('lost reply'))
    .mockResolvedValueOnce(Response.json({ results: [{ status: 'duplicate' }] }));
  expect((await report()).status).toBe(204);
  expect(send.mock.calls.map(([url]) => url)).toEqual([csrf, upload, upload]);
  const [, first, retry] = send.mock.calls;
  const headers = new Headers(first[1]?.headers);
  expect(headers.get('origin')).toBe(webOrigin());
  expect(headers.get('cookie')).toBe(
    sessionCookie.name + '=session; ' + csrfCookie.name + '=fresh'
  );
  expect(headers.get('X-Relisten-CSRF')).toBe('token');
  expect(JSON.parse(String(first[1]?.body))).toEqual({
    contract_version: 1,
    plays: [{ ...play, app_type: 2, offline: false, origin: 'live' }],
  });
  expect(retry[1]?.headers).toEqual(first[1]?.headers);
  expect(retry[1]?.body).toBe(first[1]?.body);
});

it.each([
  [new Response(null, { status: 401 }), 401],
  [Response.json({ results: [{ status: 'rejected' }] }), 422],
])('never converts a rejected account upload into a guest play (%#)', async (response, status) => {
  send.mockResolvedValueOnce(token()).mockResolvedValueOnce(response);
  expect((await report()).status).toBe(status);
  expect(send).toHaveBeenCalledTimes(2);
  expect(send.mock.calls[1][0]).toBe(upload);
});

it('stops after the second upstream error without submitting a guest play', async () => {
  send.mockResolvedValueOnce(token()).mockResolvedValue(new Response(null, { status: 503 }));
  expect((await report()).status).toBe(503);
  expect(send.mock.calls.map(([url]) => url)).toEqual([csrf, upload, upload]);
});

it('does not treat an account outage as a signed-out session', async () => {
  send.mockResolvedValueOnce(new Response(null, { status: 503 }));
  expect((await report()).status).toBe(503);
  expect(send).toHaveBeenCalledTimes(1);
});
