import {
  DEFAULT_CROSSFADE_MS,
  type PlaylistContent,
  type PlaylistContentEntry,
} from '@/domain/playlists';
import { plainBlocks } from '@/lib/guideMarkdown/plain';
import type { GuideBlock } from '@/lib/guideMarkdown/types';
import { playedLength, type PlaylistRow, type PlaylistTrackRow } from './spec';

// A playlist's rows from its content and what the server resolved for it. Pure
// and safe anywhere: the read pages build them on the server, and the editor
// builds them on the client from its draft, so an edit lays out at once.

/** A track's row, without the entry it's in (a playlist can hold a track twice). */
type ResolvedTrack = Omit<
  PlaylistTrackRow,
  | 'id'
  | 'position'
  | 'segmentId'
  | 'description'
  | 'prose'
  | 'segment'
  | 'kind'
  | 'queueKey'
  | 'start'
  | 'end'
>;

/** What the server looked up: catalog tracks by track id, and sanitized prose by owner id. */
export type PlaylistResolved = {
  tracks: Record<string, ResolvedTrack>;
  /**
   * Keyed by entry or segment id, or PLAYLIST_PROSE; `source` is the text it was
   * made from, and `ranges` the ranges its links were decided against (proseRanges).
   */
  prose: Record<string, { source: string; ranges?: string; blocks: GuideBlock[] }>;
  /**
   * Track ids the server looked up and the catalog doesn't have: unavailable for
   * good. A track id in neither this nor `tracks` was never looked up (it came
   * in with someone else's edit), and needs the server.
   */
  missing: string[];
};

/** The prose key for the playlist's own description. */
export const PLAYLIST_PROSE = 'playlist';

export type PlaylistView = {
  /** `playlist_…`: whose rows these are (QueueContext.playlist). */
  playlistId: string;
  name: string;
  /** The playlist's description, sanitized. */
  description?: GuideBlock[];
  rows: PlaylistRow[];
  /** The artist with the most tracks (the first of them, on a tie): its cover. */
  mainArtist?: { id: string; name: string };
  /** Playable tracks. */
  trackCount: number;
  /** Seconds, over the tracks the catalog has: what each plays (its range). */
  duration: number;
  /** Seconds to crossfade where entries don't join seamlessly (QueueContext.crossfade). */
  crossfade: number;
  /** What the server hasn't rendered or looked up yet (see `unresolved`). */
  unresolved: Unresolved;
};

/**
 * What in `content` the server hasn't caught up with, because `resolved` was made
 * from an older version: prose whose text changed since it was sanitized (by
 * owner id, or PLAYLIST_PROSE), shown as written meanwhile; and tracks it never
 * looked up (they came in with someone else's edit), shown unavailable meanwhile.
 * The editor marks the prose pending, and once its edits are saved asks the
 * server for a new render when any of it is here. The one place that decides.
 */
type Unresolved = { prose: string[]; tracks: string[] };

export function unresolved(content: PlaylistContent, resolved: PlaylistResolved): Unresolved {
  const missing = new Set(resolved.missing);
  const prose: string[] = [];
  const tracks: string[] = [];
  const ranges = rangesOf(content);
  const text = (id: string, source?: string, own?: string) => {
    if (source && !current(resolved, id, source, proseRanges(source, ranges, own))) prose.push(id);
  };
  text(PLAYLIST_PROSE, content.description);
  for (const segment of content.segments) {
    text(segment.id, segment.description);
    for (const entry of segment.entries) {
      text(entry.id, entry.description, entry.trackId ? entry.id : undefined);
      if (entry.trackId && !resolved.tracks[entry.trackId] && !missing.has(entry.trackId))
        tracks.push(entry.trackId);
    }
  }
  return { prose, tracks };
}

/** Whether the server needs to render the page again for any of it. */
export const needsServer = ({ prose, tracks }: Unresolved) => prose.length + tracks.length > 0;

/** Entry ids to their range, as proseRanges records it. */
export function rangesOf(content: Pick<PlaylistContent, 'segments'>): Map<string, string> {
  return new Map(
    content.segments.flatMap((s) =>
      s.entries.map((e) => [e.id, `${e.startMs ?? ''}-${e.endMs ?? ''}`])
    )
  );
}

const ENTRY_LINK = /#entry=(playlist_entry_[0-9a-z]{26})/g;

/**
 * The ranges a description's timestamp links were decided against: its own
 * entry's (a track note's bare timestamps and `#t=` links) and each entry it
 * links to with `#entry=`. Part of its render's key, so a trim re-renders the
 * prose that links into it, and nothing else.
 */
export function proseRanges(
  text: string,
  ranges: ReadonlyMap<string, string>,
  own?: string
): string {
  const ids = new Set(own ? [own] : []);
  for (const m of text.matchAll(ENTRY_LINK)) ids.add(m[1]);
  return [...ids]
    .sort()
    .map((id) => `${id}:${ranges.get(id) ?? ''}`)
    .join(',');
}

/** Whether the server's render of `id` was made from this text, against these ranges. */
function current(resolved: PlaylistResolved, id: string, source: string, ranges: string) {
  const known = resolved.prose[id];
  return known?.source === source && (known.ranges ?? '') === ranges;
}

/**
 * Prose for `text`: the server's sanitized copy while it still matches (its
 * text, and the ranges its links depend on), else the text as written (an edit
 * the server hasn't rendered yet).
 */
function proseFor(
  resolved: PlaylistResolved,
  id: string,
  text: string | undefined,
  ranges: ReadonlyMap<string, string>,
  own?: string
) {
  if (!text) return undefined;
  return current(resolved, id, text, proseRanges(text, ranges, own))
    ? resolved.prose[id].blocks
    : plainBlocks(text);
}

export function playlistView(content: PlaylistContent, resolved: PlaylistResolved): PlaylistView {
  const rows: PlaylistRow[] = [];
  const pending = unresolved(content, resolved);
  const ranges = rangesOf(content);
  const lookingUp = new Set(pending.tracks);

  let duration = 0;
  for (const segment of content.segments) {
    const heading = segment.description
      ? {
          id: segment.id,
          description: segment.description,
          prose: proseFor(resolved, segment.id, segment.description, ranges) ?? [],
        }
      : null;
    // A segment of prose alone (no entries) reads as a text block between groups.
    if (heading && segment.entries.length === 0) {
      rows.push({
        id: segment.id,
        position: rows.length + 1,
        segmentId: segment.id,
        description: heading.description,
        prose: heading.prose,
        segment: null,
        kind: 'text',
      });
      continue;
    }
    for (const entry of segment.entries) {
      const fields = {
        id: entry.id,
        position: rows.length + 1,
        segmentId: segment.id,
        description: entry.description,
        prose: proseFor(
          resolved,
          entry.id,
          entry.description,
          ranges,
          entry.trackId ? entry.id : undefined
        ),
        segment: heading,
      };
      const track = entry.trackId ? resolved.tracks[entry.trackId] : undefined;
      if (!entry.trackId) rows.push({ ...fields, kind: 'text' });
      else if (!track)
        rows.push({
          ...fields,
          kind: 'unavailable',
          ...(lookingUp.has(entry.trackId) && { pending: true }),
        });
      else {
        const range = rangeSeconds(entry);
        duration += playedLength({ ...range, songDuration: track.songDuration }) ?? 0;
        rows.push({ ...track, ...fields, ...range, kind: 'track', queueKey: entry.id });
      }
    }
  }
  return {
    playlistId: content.playlistId,
    name: content.name,
    description: proseFor(resolved, PLAYLIST_PROSE, content.description, ranges),
    rows,
    mainArtist: mainArtist(rows),
    trackCount: rows.filter((r) => r.kind === 'track').length,
    duration,
    crossfade: (content.crossfadeMs ?? DEFAULT_CROSSFADE_MS) / 1000,
    unresolved: pending,
  };
}

function mainArtist(rows: PlaylistRow[]): PlaylistView['mainArtist'] {
  const counts = new Map<string, { id: string; name: string; tracks: number }>();
  for (const row of rows) {
    if (row.kind !== 'track') continue;
    const artist = counts.get(row.artistId) ?? {
      id: row.artistId,
      name: row.artistName,
      tracks: 0,
    };
    artist.tracks++;
    counts.set(row.artistId, artist);
  }
  // Stable: a tie keeps the playlist's order.
  const main = [...counts.values()].sort((a, b) => b.tracks - a.tracks)[0];
  return main && { id: main.id, name: main.name };
}

/** An entry's range in seconds, as a row holds it: absent ends left out. */
export function rangeSeconds(entry: PlaylistContentEntry): { start?: number; end?: number } {
  return {
    ...(entry.startMs !== undefined && { start: entry.startMs / 1000 }),
    ...(entry.endMs !== undefined && { end: entry.endMs / 1000 }),
  };
}
