// One-shot playlist writes from anywhere on the site (the Add to Playlist menu),
// without an editor open. Each is one request with fresh IDs, so retrying it
// is safe. Tracks added together go in as one segment, so a run (Twist → Jam)
// stays together under shuffle.

import { retargetLinks } from '@/domain/playlistOps';
import {
  type CreatePlaylistRequestWire,
  PLAYLIST_NAME_MAX,
  type PlaylistEntryInputWire,
  type PlaylistSnapshotWire,
  type PlaylistSummaryWire,
} from '@/domain/playlists';
import { newTypeId } from '@/domain/typeid';
import { type PlaylistTransport, playlistTransport } from './transport';

export type OwnPlaylist = {
  id: string;
  name: string;
  trackCount: number;
  revision: number;
  updatedAt: string;
};

/** What to add: tracks, or one track as a clip from `startMs` into it (Add Clip to Playlist). */
export type AddedTracks = { trackIds: readonly string[]; startMs?: number };

const entries = ({ trackIds, startMs }: AddedTracks): PlaylistEntryInputWire[] =>
  trackIds.map((track_id) => ({
    entry_id: newTypeId('playlist_entry'),
    track_id,
    ...(trackIds.length === 1 && startMs && startMs > 0 && { start_ms: Math.round(startMs) }),
  }));

/** The listener's playlists that can take tracks (not archived), most recently changed first. */
export async function ownPlaylists(
  transport: PlaylistTransport = playlistTransport
): Promise<OwnPlaylist[]> {
  const library = await transport.library();
  return library.playlists
    .filter((p: PlaylistSummaryWire) => !p.archived)
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
    .map((p) => ({
      id: p.playlist_id,
      name: p.name,
      trackCount: p.track_count ?? p.entry_count,
      revision: p.revision,
      updatedAt: p.updated_at,
    }));
}

/** A new playlist, holding these tracks (none is fine). */
export async function createPlaylist(
  { name, trackIds = [], startMs }: { name: string } & Partial<AddedTracks>,
  transport: PlaylistTransport = playlistTransport
): Promise<{ playlistId: string; revision: number }> {
  const playlistId = newTypeId('playlist');
  const created = await transport.create({
    contract_version: 1,
    command_id: newTypeId('command'),
    playlist_id: playlistId,
    metadata: { name },
    segments: trackIds.length
      ? [{ segment_id: newTypeId('playlist_segment'), entries: entries({ trackIds, startMs }) }]
      : [],
  });
  return { playlistId: created.playlist_id, revision: created.revision };
}

/**
 * Appends tracks to a playlist as one new segment. Its ID (and the revision it
 * made) is what undo removes.
 *
 * The batch isn't held to a revision (no expected_revision): an append fits
 * whatever the playlist has become. Each operation still says which revision it
 * was made against, as the server records: the one the menu listed.
 */
export async function addToPlaylist(
  playlist: { id: string; revision: number },
  tracks: AddedTracks,
  transport: PlaylistTransport = playlistTransport
): Promise<{ segmentId: string; revision: number }> {
  const segmentId = newTypeId('playlist_segment');
  const response = await transport.batch(playlist.id, [
    {
      operation_id: newTypeId('playlist_operation'),
      base_revision: playlist.revision,
      operation_type: 'insert_segment',
      payload: { segment_id: segmentId, entries: entries(tracks) },
    },
  ]);
  return { segmentId, revision: response.head_revision };
}

/** Undoes addToPlaylist, made against the revision the add made. */
export async function removeSegment(
  playlistId: string,
  added: { segmentId: string; revision: number },
  transport: PlaylistTransport = playlistTransport
): Promise<void> {
  const { segmentId, revision } = added;
  await transport.batch(playlistId, [
    {
      operation_id: newTypeId('playlist_operation'),
      base_revision: revision,
      operation_type: 'delete_segment',
      payload: { segment_id: segmentId },
    },
  ]);
}

/**
 * Copies a public playlist (someone else's, or the listener's own) into their
 * playlists, private, with its name as it is. The server makes the copy; the
 * command ID is made once, so the transport's retries can't make two.
 */
export async function copyPublicPlaylist(
  publicCode: string,
  transport: PlaylistTransport = playlistTransport
): Promise<{ playlistId: string }> {
  const created = await transport.copy(publicCode, newTypeId('command'));
  return { playlistId: created.playlist_id };
}

const COPY_SUFFIX = ' copy';

/**
 * "<name> copy", shortening the name rather than the suffix to fit. Measured in
 * UTF-16 units, as the editor's limit is (the server counts code points, which
 * is never more), and cut between code points, so an emoji isn't split.
 */
export function copyName(name: string): string {
  const room = PLAYLIST_NAME_MAX - COPY_SUFFIX.length;
  let kept = '';
  for (const char of name) {
    if (kept.length + char.length > room) break;
    kept += char;
  }
  return kept.trim() + COPY_SUFFIX;
}

/**
 * The create request for a copy of one of the listener's playlists, named
 * "<name> copy": its description, every segment in order with its intro, and
 * every entry with its note, under fresh IDs (the server never accepts one it
 * has seen). Timestamp links between its entries point at the copy's.
 * Segments with neither entries nor an intro are dropped: one can't be empty.
 */
export function duplicateRequest(snapshot: PlaylistSnapshotWire): CreatePlaylistRequestWire {
  const renamed = Object.fromEntries(
    snapshot.segments.flatMap((segment) =>
      segment.entries.map((entry) => [entry.entry_id, newTypeId('playlist_entry')])
    )
  );
  const relink = (text: string | null | undefined) =>
    text ? retargetLinks(text, renamed) : undefined;
  const playlistId = newTypeId('playlist');
  return {
    contract_version: 1,
    command_id: newTypeId('command'),
    playlist_id: playlistId,
    metadata: {
      name: copyName(snapshot.metadata.name),
      ...(snapshot.metadata.description && {
        description: relink(snapshot.metadata.description),
      }),
      ...(snapshot.metadata.crossfade_ms !== undefined && {
        crossfade_ms: snapshot.metadata.crossfade_ms,
      }),
    },
    segments: snapshot.segments
      .filter((segment) => segment.entries.length > 0 || segment.description)
      .map((segment) => ({
        segment_id: newTypeId('playlist_segment'),
        ...(segment.description && { description: relink(segment.description) }),
        entries: segment.entries.map((entry) => ({
          entry_id: renamed[entry.entry_id],
          ...(entry.track_id && { track_id: entry.track_id }),
          ...(entry.description && { description: relink(entry.description) }),
          // Its range too: a copy of chapters is chapters, not the whole track again.
          ...(entry.start_ms != null && { start_ms: entry.start_ms }),
          ...(entry.end_ms != null && { end_ms: entry.end_ms }),
        })),
      })),
  };
}

/** Makes a copy of one of the listener's playlists, as it is on the server now. */
export async function duplicatePlaylist(
  playlistId: string,
  transport: PlaylistTransport = playlistTransport
): Promise<{ playlistId: string }> {
  const created = await transport.create(duplicateRequest(await transport.snapshot(playlistId)));
  return { playlistId: created.playlist_id };
}
