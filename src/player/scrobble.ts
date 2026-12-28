import { isPlaylistId } from '@/domain/playlists';
import { isTypeId, newTypeId } from '@/domain/typeid';
import { fetchCatalog } from '@/lib/catalogFetch';
import type { QueueItem } from './queue/model';

type PlayDetails = Pick<QueueItem, 'duration' | 'entryId'> & { startedAt?: number };

function accountRequest(path: string, init?: RequestInit) {
  return fetch(path, {
    credentials: 'same-origin',
    cache: 'no-store',
    redirect: 'error',
    keepalive: true,
    signal: AbortSignal.timeout(10_000),
    ...init,
  });
}

// A retry must keep both the session-bound token and the exact play. The User
// Service deduplicates by account, qualification time and play ID together.
async function uploadPlay(token: string, body: string) {
  const upload = () =>
    accountRequest('/v1/history/plays:batch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Relisten-CSRF': token },
      body,
    });
  const result = await upload().catch(() => null);
  if (!result || result.status >= 500) await upload();
}

/** The User Service counts live uploads toward popularity, so each play has one destination. */
export async function scrobblePlay(
  trackId: string,
  playlistId?: string,
  { startedAt, entryId, duration }: PlayDetails = {}
): Promise<void> {
  const track = {
    track_id: trackId,
    playlist_id: isPlaylistId(playlistId) ? playlistId : undefined,
  };
  const qualifiedAt = Date.now();
  try {
    // The document only knows a session cookie was present. It may have expired.
    const hasSession =
      typeof document !== 'undefined' && document.documentElement.dataset.relistenSession;
    const csrf = hasSession ? await accountRequest('/api/user/v1/csrf') : null;
    if (!csrf || csrf.status === 401) {
      await fetchCatalog('/api/v4/live/play', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...track, app_type: 'web' }),
        keepalive: true,
      });
      return;
    }

    if (!csrf.ok) return;
    const { request_token } = await csrf.json();
    if (!request_token) return;
    const ms = Math.round((duration ?? 0) * 1000);
    const play = {
      ...track,
      play_id: newTypeId('play', qualifiedAt),
      qualified_at: new Date(qualifiedAt).toISOString(),
      started_at: new Date(Math.min(startedAt ?? qualifiedAt, qualifiedAt)).toISOString(),
      app_type: 2, // SourceTrackPlayAppType.Web
      offline: false,
      origin: 'live',
      playlist_entry_id:
        track.playlist_id && entryId && isTypeId(entryId, 'playlist_entry') ? entryId : undefined,
      catalog_duration_ms: ms > 0 && ms <= 2_147_483_647 ? ms : undefined,
    };
    await uploadPlay(request_token, JSON.stringify({ contract_version: 1, plays: [play] }));
  } catch {
    // Reporting is best effort and must never interrupt playback.
  }
}
