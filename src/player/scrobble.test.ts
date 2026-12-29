import { afterEach, expect, it, vi } from 'vitest';
import { livePlayReport } from '@/domain/livePlay';
import { scrobblePlay } from './scrobble';

const track = 'track_6aaf982021nrst0m68ew1djerc';
const playlist = 'playlist_019b3ck260frf8scc8n2g53rrq';
const entry = 'playlist_entry_019b3ck260frf8scc8n2g53rrs';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it('reports one qualified play to web with its timing and playlist credit', async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  const now = Date.now();
  const send = vi.fn<typeof fetch>().mockResolvedValue(new Response());
  vi.stubGlobal('fetch', send);

  await scrobblePlay(track, playlist, { startedAt: now - 8000, entryId: entry, duration: 252.5 });

  expect(send).toHaveBeenCalledOnce();
  const [url, init] = send.mock.calls[0];
  expect(url).toBe('/api/live/play');
  expect(init).toMatchObject({ method: 'POST', keepalive: true, redirect: 'error' });
  expect(new Headers(init?.headers).get('Content-Type')).toBe('application/json');
  expect(livePlayReport.parse(JSON.parse(String(init?.body)))).toEqual({
    play_id: expect.any(String),
    track_id: track,
    qualified_at: new Date(now).toISOString(),
    started_at: new Date(now - 8000).toISOString(),
    playlist_id: playlist,
    playlist_entry_id: entry,
    catalog_duration_ms: 252500,
  });
});

it('omits both playlist fields for a share code and never retries a lost reply', async () => {
  const send = vi.fn<typeof fetch>().mockRejectedValue(new TypeError('lost reply'));
  vi.stubGlobal('fetch', send);

  await scrobblePlay(track, 'dd8fe8bea16ae7c88051fce53919a92d', { entryId: entry });

  expect(send).toHaveBeenCalledOnce();
  const play = JSON.parse(String(send.mock.calls[0][1]?.body));
  expect(play.track_id).toBe(track);
  expect(play).not.toHaveProperty('playlist_id');
  expect(play).not.toHaveProperty('playlist_entry_id');
});
