import { href } from '@timber-js/app/routes';
import type { LivePlayReport } from '@/domain/livePlay';
import { isPlaylistId } from '@/domain/playlists';
import { isTypeId, newTypeId } from '@/domain/typeid';
import type { QueueItem } from './queue/model';

type PlayDetails = Pick<QueueItem, 'duration' | 'entryId'> & { startedAt?: number };

/** Report once. Only the server knows whether the destination can deduplicate a retry. */
export async function scrobblePlay(
  trackId: string,
  playlistId?: string,
  { startedAt, entryId, duration }: PlayDetails = {}
): Promise<void> {
  try {
    const qualifiedAt = Date.now();
    const playlist = isPlaylistId(playlistId) ? playlistId : undefined;
    const ms = Math.round((duration ?? 0) * 1000);
    const play = {
      play_id: newTypeId('play', qualifiedAt),
      track_id: trackId,
      qualified_at: new Date(qualifiedAt).toISOString(),
      started_at: new Date(Math.min(startedAt ?? qualifiedAt, qualifiedAt)).toISOString(),
      playlist_id: playlist,
      playlist_entry_id:
        playlist && entryId && isTypeId(entryId, 'playlist_entry') ? entryId : undefined,
      catalog_duration_ms: ms > 0 && ms <= 2_147_483_647 ? ms : undefined,
    } satisfies LivePlayReport;

    await fetch(href('/api/live/play'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(play),
      keepalive: true,
      redirect: 'error',
      // Allow web a token lookup and two upload attempts, each bounded to 10s.
      signal: AbortSignal.timeout(35_000),
    });
  } catch {
    // Reporting is best effort and must never interrupt playback.
  }
}
