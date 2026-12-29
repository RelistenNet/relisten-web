// ---------------------------------------------------------------------------
// Building queue items from the app's data, on the server or the client.
// Tracks without an mp3 file aren't queued: there'd be nothing to play.
// ---------------------------------------------------------------------------

import { href } from '@timber-js/app/routes';
import type { PlayableTrack, TrackSong } from '@/domain/types';
import type { ShowRow } from '@/ui/shows/rows';
import { playableRange, type QueueContext, type QueueItem } from './model';

export type ShowInfo = { id: string; date: string; venue?: { name?: string } };

/**
 * A tape, as far as playing it goes: a full `Source` or a projected one
 * (`SongsSource`). Its tracks take the tape's id as their source id.
 */
export type PlayableTape = {
  id: string;
  top?: true;
  sets: readonly { tracks?: readonly Omit<PlayableTrack, 'sourceId'>[] }[];
};

/** "Grateful Dead · 1977-05-08" */
export const showLabel = (artistName: string, date: string) =>
  [artistName, date].filter(Boolean).join(' · ');

/** One tape's tracks (all of them, or the ones named in `trackSlugs`), in order. */
export function showContext({
  show,
  source,
  artistSlug,
  artistName,
  trackSlugs,
}: {
  show: ShowInfo;
  source: PlayableTape;
  artistSlug: string;
  artistName: string;
  trackSlugs?: readonly string[];
}): QueueContext {
  const tracks = source.sets
    .flatMap((set) => set.tracks ?? [])
    .filter((t) => !trackSlugs || (t.slug && trackSlugs.includes(t.slug)));
  const items: QueueItem[] = [];
  for (const t of tracks) {
    const item = trackItem(
      { ...t, sourceId: source.id },
      {
        showId: show.id,
        date: show.date,
        artistSlug,
        artistName,
        venue: show.venue?.name,
        topTape: source.top,
      }
    );
    if (item) items.push(item);
  }
  return {
    label: showLabel(artistName, show.date),
    items,
  };
}

/** One track of a tape, as a queue item (Play next / Add to queue), or null if it has no file. */
export function showTrackItem({
  show,
  track,
  topTape,
  artistSlug,
  artistName,
}: {
  show: ShowInfo;
  track: PlayableTrack;
  /** The track is on the show's top tape. */
  topTape?: true;
  artistSlug: string;
  artistName: string;
}): QueueItem | null {
  return trackItem(track, {
    showId: show.id,
    date: show.date,
    artistSlug,
    artistName,
    venue: show.venue?.name,
    topTape,
  });
}

/** What of a row the player reads: its track, its show, and (a playlist entry) its queue key. */
export type SongRowSource = Pick<
  ShowRow,
  'track' | 'showId' | 'date' | 'artistSlug' | 'artistName' | 'venueName' | 'queueKey'
> & {
  /** A playlist entry's range, in seconds into the file. */
  start?: number;
  end?: number;
  /** The track is on its show's top tape. */
  topTape?: true;
};

/** A table row's track (a song's performance, a show's or playlist's track), or null if it has no file. */
export function songRowItem(row: SongRowSource): QueueItem | null {
  if (!row.track) return null;
  const item = trackItem(row.track, {
    showId: row.showId,
    date: row.date,
    artistSlug: row.artistSlug,
    artistName: row.artistName,
    venue: row.venueName,
    topTape: row.topTape,
  });
  if (!item) return null;
  return {
    ...item,
    // A playlist entry: keyed by it, and it named, so its edits reach the queue.
    ...(row.queueKey && { key: row.queueKey, entryId: row.queueKey }),
    ...playableRange(row.start, row.end, item.duration),
  };
}

function trackItem(
  t: PlayableTrack,
  show: {
    showId: string;
    date: string;
    artistSlug: string;
    artistName: string;
    venue?: string;
    topTape?: true;
  }
): QueueItem | null {
  if (!t.mp3Url) return null;
  return {
    key: t.id,
    trackId: t.id,
    sourceId: t.sourceId,
    ...(show.topTape && { topTape: true as const }),
    showId: show.showId,
    artistSlug: show.artistSlug,
    artistName: show.artistName,
    date: show.date,
    trackSlug: t.slug ?? '',
    title: t.title ?? '',
    ...(t.duration ? { duration: t.duration } : {}),
    ...(t.position ? { position: t.position } : {}),
    ...(show.venue ? { venue: show.venue } : {}),
    mp3Url: t.mp3Url,
  };
}

/** A track menu's link per song: a file can hold several (a segue). */
export const songLinks = (artistSlug: string, songs: readonly TrackSong[] = []) =>
  songs.map((song) => ({
    label: `See all “${song.name}”`,
    // The song page redirects an id to the song's slug.
    href: href('/artists/[artistSlug]/songs/[songSlug]', { artistSlug, songSlug: song.id }),
  }));
