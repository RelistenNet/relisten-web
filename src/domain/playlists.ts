import { z } from 'zod/v4';

// Playlists. The wire types mirror the parts of Relisten.Accounts.Contracts
// (RelistenApi: Playlists/PlaylistResponses.cs, PlaylistSharingContracts.cs,
// Library/FavoriteSyncContracts.cs) that the web reads, by hand. JSON is snake_case;
// pages render the view built in src/features/playlist, not these.

/** Only the fields the web reads; the contract has more. */
/**
 * Plays started from a playlist, per window (48h, 7d, 30d, 1y), as of the
 * row's `popularity_as_of`.
 */
export interface PlaylistPopularityWire {
  windows?: Partial<Record<'48h' | '7d' | '30d' | '1y', { plays: number }>>;
}

export interface PlaylistSummaryWire {
  playlist_id: string;
  name: string;
  entry_count: number;
  /** Absent in summaries stored before text entries existed: then every entry is a track. */
  track_count?: number;
  /** The author's Markdown. Absent from User Services older than the field. */
  description?: string | null;
  archived: boolean;
  revision: number;
  updated_at: string;
  public_code?: string | null;
  published?: boolean;
  taken_down?: boolean;
  /** Set while it's public (published, not archived or taken down); null otherwise. */
  follower_count?: number | null;
  /** While it's public; absent or null when it has no snapshot yet. */
  popularity?: PlaylistPopularityWire | null;
  /** Seconds of its catalog tracks. Absent from User Services older than the field. */
  duration_seconds?: number;
  /** Typed ids (`artist_…`), most tracks first. Absent from User Services older than the field. */
  artist_ids?: string[];
}

interface PublicPlaylistOwnerWire {
  id: string;
  username: string;
}

/** An unavailable head (unpublished, archived, taken down, owner gone) carries only the id. */
export interface FollowedPlaylistHeadWire {
  playlist_id: string;
  available: boolean;
  public_code?: string;
  name?: string;
  owner?: PublicPlaylistOwnerWire;
  revision?: number;
  follower_count?: number;
  /** Absent or null when it has no popularity snapshot yet. */
  popularity?: PlaylistPopularityWire | null;
}

export interface LibrarySnapshotWire {
  history_generation: string;
  playlists: PlaylistSummaryWire[];
  followed_playlists: FollowedPlaylistHeadWire[];
}

interface PlaylistEntryWire {
  entry_id: string;
  /** Null for a text-only entry. */
  track_id: string | null;
  rank: string;
  description?: string | null;
  /** The entry's range, in milliseconds into the file; null: the file's start or end. */
  start_ms?: number | null;
  end_ms?: number | null;
}

interface PlaylistSegmentWire {
  segment_id: string;
  rank: string;
  entries: PlaylistEntryWire[];
  description?: string | null;
}

interface PlaylistMetadataWire {
  name: string;
  description?: string | null;
  /** Absent from User Services older than ranges: then the default. */
  crossfade_ms?: number;
}

/** `GET /api/user/v1/playlists/{id}/snapshot`: segments and entries come in rank order. */
export interface PlaylistSnapshotWire {
  history_generation: string;
  playlist_id: string;
  revision: number;
  archived: boolean;
  metadata: PlaylistMetadataWire;
  segments: PlaylistSegmentWire[];
  updated_at: string;
  public_code?: string | null;
  published?: boolean;
  taken_down?: boolean;
}

/** `GET /api/user/v1/public-playlists/{code}`. */
export interface PublicPlaylistSnapshotWire {
  history_generation: string;
  playlist_id: string;
  public_code: string;
  revision: number;
  owner: PublicPlaylistOwnerWire;
  metadata: PlaylistMetadataWire;
  segments: PlaylistSegmentWire[];
}

/** One row of `GET /api/user/v1/public-playlists`: published, not archived or taken down, from an active owner. */
interface PublicPlaylistListItemWire {
  playlist_id: string;
  public_code: string;
  name: string;
  /** The author's Markdown. Absent from User Services older than the field. */
  description?: string | null;
  owner: PublicPlaylistOwnerWire;
  track_count: number;
  duration_seconds: number;
  updated_at: string;
  follower_count: number;
  popularity?: PlaylistPopularityWire | null;
  /**
   * Typed v4 ids (`artist_…`) of the artists its tracks belong to, most tracks
   * first. Absent from User Services older than the field.
   */
  artist_ids?: string[];
}

/** `GET /api/user/v1/public-playlists`. A null cursor is the last page. */
export interface PublicPlaylistListWire {
  contract_version: number;
  playlists: PublicPlaylistListItemWire[];
  next_cursor: string | null;
}

/** A canonical playlist TypeID (`playlist_` and 26 base32 characters): what the play endpoint accepts. */
const PlaylistIdSchema = z.string().regex(/^playlist_[0-9a-z]{26}$/);
export const isPlaylistId = (id: unknown): id is string => PlaylistIdSchema.safeParse(id).success;

// ---- Authored content, as pages and the editor read it -------------------------

/**
 * A playlist's authored content: segments and entries in play order, with no
 * ranks (the server owns those). Descriptions are absent rather than blank.
 */
export type PlaylistContent = {
  playlistId: string;
  generation: string;
  revision: number;
  name: string;
  description?: string;
  /**
   * Milliseconds to crossfade between entries that don't join seamlessly, when
   * not the default (`DEFAULT_CROSSFADE_MS`): absent means the default, so a
   * playlist reads the same whether or not the server wrote it out.
   */
  crossfadeMs?: number;
  segments: PlaylistContentSegment[];
};

export type PlaylistContentSegment = {
  id: string;
  description?: string;
  entries: PlaylistContentEntry[];
};

/**
 * `trackId` is null for a text-only entry, which always has a description.
 * `startMs`/`endMs`: the part of the file a track entry plays, absent for its
 * start or end (docs/playlist-ranges.md).
 */
export type PlaylistContentEntry = {
  id: string;
  trackId: string | null;
  description?: string;
  startMs?: number;
  endMs?: number;
};

/** The server's default crossfade, and its limits (RelistenApi: PlaylistCrossfade). */
export const DEFAULT_CROSSFADE_MS = 4000;
export const MAX_CROSSFADE_MS = 12_000;
/** The shortest range an entry may play (RelistenApi: PlaylistValidation.MinimumRangeMs). */
export const MIN_RANGE_MS = 5000;

const text = (s: string | null | undefined) => (s?.trim() ? s : undefined);

/** A crossfade as content holds it: absent when it's the default. */
export const crossfadeOf = (ms: number | null | undefined): number | undefined =>
  ms === null || ms === undefined || ms === DEFAULT_CROSSFADE_MS ? undefined : ms;

/** A range end as content holds it: absent when unset. */
const rangeEnd = (ms: number | null | undefined) => (ms === null ? undefined : ms);

export function toPlaylistContent(
  s: Pick<
    PlaylistSnapshotWire,
    'playlist_id' | 'history_generation' | 'revision' | 'metadata' | 'segments'
  >
): PlaylistContent {
  return {
    playlistId: s.playlist_id,
    generation: s.history_generation,
    revision: s.revision,
    name: s.metadata.name,
    description: text(s.metadata.description),
    crossfadeMs: crossfadeOf(s.metadata.crossfade_ms),
    segments: s.segments.map((seg) => ({
      id: seg.segment_id,
      description: text(seg.description),
      entries: seg.entries.map((e) => ({
        id: e.entry_id,
        trackId: e.track_id,
        description: text(e.description),
        startMs: rangeEnd(e.start_ms),
        endMs: rangeEnd(e.end_ms),
      })),
    })),
  };
}

// ---- Writes (RelistenApi: Playlists/PlaylistRequests.cs, PlaylistResponses.cs) ----

/** The longest name the server takes (the editor's fields stop there too). */
export const PLAYLIST_NAME_MAX = 100;

/** The server's rule for a playlist's name: 1–100 characters, trimmed. */
export const PlaylistName = z
  .string()
  .trim()
  .min(1, 'Give it a name.')
  .max(PLAYLIST_NAME_MAX, `Names can be up to ${PLAYLIST_NAME_MAX} characters.`);

export interface PlaylistEntryInputWire {
  entry_id: string;
  /** Omitted for a text-only entry. */
  track_id?: string;
  description?: string;
  /** Omitted for the file's start or end. */
  start_ms?: number;
  end_ms?: number;
}

interface PlaylistSegmentInputWire {
  segment_id: string;
  entries: PlaylistEntryInputWire[];
  description?: string;
}

/** `POST /api/user/v1/playlists`. */
export interface CreatePlaylistRequestWire {
  contract_version: 1;
  command_id: string;
  playlist_id: string;
  metadata: { name: string; description?: string; crossfade_ms?: number };
  segments: PlaylistSegmentInputWire[];
}

export interface PlaylistCreatedWire {
  contract_version: 1;
  history_generation: string;
  playlist_id: string;
  revision: number;
}

/**
 * Where an entry moves: into an existing segment (after or before an entry in it,
 * else at its end), or into a new segment (after or before a segment, else last).
 */
type PlaylistEntryDestinationWire =
  | { segment_id: string; after_entry_id?: string; before_entry_id?: string }
  | { new_segment_id: string; after_segment_id?: string; before_segment_id?: string };

/**
 * An operation's type and payload, by type. A text field that's present sets it
 * (null clears it); absent leaves it alone. Anchors that no longer exist fall
 * back to the end, as the server does.
 */
type PlaylistOperationPayloads = {
  update_metadata: { name?: string; description?: string | null; crossfade_ms?: number };
  insert_segment: {
    segment_id: string;
    entries: PlaylistEntryInputWire[];
    after_segment_id?: string;
    before_segment_id?: string;
    description?: string;
  };
  update_segment: { segment_id: string; description?: string | null };
  move_segment: { segment_id: string; after_segment_id?: string; before_segment_id?: string };
  delete_segment: { segment_id: string };
  insert_entries: {
    segment_id: string;
    entries: PlaylistEntryInputWire[];
    after_entry_id?: string;
    before_entry_id?: string;
  };
  update_entry: {
    entry_id: string;
    description?: string | null;
    start_ms?: number | null;
    end_ms?: number | null;
  };
  move_entry: { entry_id: string; destination: PlaylistEntryDestinationWire };
  delete_entry: { entry_id: string };
};

type PlaylistOperationType = keyof PlaylistOperationPayloads;

/** One operation, before it's sent: the envelope adds its id and base revision. */
export type PlaylistOp = {
  [T in PlaylistOperationType]: { operation_type: T; payload: PlaylistOperationPayloads[T] };
}[PlaylistOperationType];

export type PlaylistOperationWire = PlaylistOp & { operation_id: string; base_revision: number };

/** `PUT /api/user/v1/playlists/{id}/publication`: converges on the state asked for. */
/** `PUT /api/user/v1/playlists/{id}/archive-state`: converges on the state asked for. */
export interface PlaylistArchivedWire {
  contract_version: 1;
  history_generation: string;
  playlist_id: string;
  archived: boolean;
  changed: boolean;
}

export interface PlaylistPublicationWire {
  contract_version: 1;
  history_generation: string;
  playlist_id: string;
  published: boolean;
  public_code: string | null;
  changed: boolean;
}

/** `POST /api/user/v1/playlists/{id}/operations:batch`. */
export interface PlaylistBatchRequestWire {
  contract_version: 1;
  operations: PlaylistOperationWire[];
  /** Refuse the batch (409 `revision_conflict`) unless the playlist is at this revision. */
  expected_revision?: number;
}

/**
 * `applied` and `no_op` succeeded. The rest were skipped: `target_missing`,
 * `target_deleted`, `parent_missing` (its segment is gone), `id_conflict` (a
 * created ID was used before).
 */
export type PlaylistOperationStatus =
  | 'applied'
  | 'no_op'
  | 'target_missing'
  | 'target_deleted'
  | 'parent_missing'
  | 'id_conflict';

export interface PlaylistBatchResponseWire {
  contract_version: 1;
  history_generation: string;
  head_revision: number;
  results: { operation_id: string; status: PlaylistOperationStatus; revision: number | null }[];
}
