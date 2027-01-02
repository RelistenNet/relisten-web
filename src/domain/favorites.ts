// Favorites, synced with the User Service as the apps do
// (docs/favorites.md). Mirrors Relisten.Accounts.Contracts/Library in RelistenApi.
// Pure: the wire shapes and the one reducer every answer goes through. No fetch,
// no React.

/** Every kind the User Service takes. The catalog's v4 IDs are already these targets' IDs. */
export const FAVORITE_TARGET_KINDS = [
  'artist',
  'show',
  'source',
  'track',
  'song',
  'imported_song',
  'venue',
  'imported_venue',
  'tour',
  'playlist',
] as const;

export type FavoriteTargetKind = (typeof FAVORITE_TARGET_KINDS)[number];

export interface FavoriteTarget {
  kind: FavoriteTargetKind;
  /** The catalog's v4 ID (`artist_…`, `song_…`), or a playlist's. */
  id: string;
}

export type FavoriteDesiredState = 'favorite' | 'not_favorite';

export interface FavoriteSnapshotItemWire {
  favorite_id: string;
  target: FavoriteTarget;
  created_at: string;
  updated_at: string;
}

/** The favorites part of `GET /v1/library/snapshot` (its playlists are src/domain/playlists.ts's). */
export interface FavoriteSnapshotWire {
  contract_version: number;
  library_revision: number;
  next_cursor: string;
  favorites: FavoriteSnapshotItemWire[];
  history_generation?: string;
}

/** One of `GET /v1/library/changes`'s; playlist changes ride the same feed and are skipped here. */
export interface LibraryChangeWire {
  change_id: string;
  revision: number;
  change_type: string;
  favorite_id?: string;
  target?: FavoriteTarget;
  changed_at: string;
}

export interface LibraryChangesWire {
  contract_version: number;
  library_revision: number;
  changes: LibraryChangeWire[];
  next_cursor: string;
  has_more: boolean;
  history_generation?: string;
}

export type FavoriteMutationWire =
  | { mutation_id: string; target: FavoriteTarget; desired_state: 'favorite'; favorite_id: string }
  | { mutation_id: string; target: FavoriteTarget; desired_state: 'not_favorite' };

export interface FavoriteMutationBatchRequestWire {
  contract_version: 1;
  mutations: FavoriteMutationWire[];
}

export interface FavoriteMutationResultWire {
  mutation_id: string;
  target: FavoriteTarget;
  desired_state: FavoriteDesiredState;
  changed: boolean;
  submitted_favorite_id: string | null;
  canonical_favorite_id: string | null;
  library_revision: number;
}

export interface FavoriteMutationBatchResponseWire {
  contract_version: number;
  library_revision: number;
  results: FavoriteMutationResultWire[];
}

/** The 410 `/api/user/v1/library/changes` answers when its cursor is gone: take a new snapshot. */
export const SYNC_CURSOR_EXPIRED = 'sync_cursor_expired';

/** Codes that refuse one mutation in a batch (not the batch's transport). */
export const MUTATION_REFUSAL_CODES = [
  'favorite_id_conflict',
  'idempotency_conflict',
  'invalid_favorite_mutation',
  'quota_exceeded',
] as const;

const KINDS = new Set<string>(FAVORITE_TARGET_KINDS);

export function isFavoriteTargetKind(kind: string): kind is FavoriteTargetKind {
  return KINDS.has(kind);
}

export function targetKey(target: FavoriteTarget): string {
  return `${target.kind}:${target.id}`;
}

// --- What the server has acknowledged -----------------------------------------

export interface AcknowledgedFavorite {
  target: FavoriteTarget;
  present: boolean;
  /** Set while present. */
  favoriteId?: string;
  /** The library revision this row was last decided at; an older answer doesn't overwrite it. */
  revision: number;
}

export interface FavoriteLibrary {
  favorites: ReadonlyMap<string, AcknowledgedFavorite>;
  /** Where `/api/user/v1/library/changes` picks up. */
  cursor: string;
  revision: number;
  historyGeneration?: string;
}

/** A snapshot replaces everything: what it doesn't list isn't a favorite. Unknown kinds are skipped. */
export function librarySnapshot(snapshot: FavoriteSnapshotWire): FavoriteLibrary {
  const favorites = new Map<string, AcknowledgedFavorite>();
  for (const item of snapshot.favorites) {
    if (!isFavoriteTargetKind(item.target.kind)) continue;
    favorites.set(targetKey(item.target), {
      target: item.target,
      present: true,
      favoriteId: item.favorite_id,
      revision: snapshot.library_revision,
    });
  }
  return {
    favorites,
    cursor: snapshot.next_cursor,
    revision: snapshot.library_revision,
    historyGeneration: snapshot.history_generation,
  };
}

function decide(
  favorites: Map<string, AcknowledgedFavorite>,
  target: FavoriteTarget,
  present: boolean,
  favoriteId: string | undefined,
  revision: number
) {
  if (!isFavoriteTargetKind(target.kind)) return;
  const key = targetKey(target);
  const row = favorites.get(key);
  // The server's revisions order every answer: an older one never undoes a newer.
  if (row && row.revision > revision) return;
  favorites.set(key, { target, present, favoriteId: present ? favoriteId : undefined, revision });
}

/**
 * A page of changes applied, or `resnapshot` when the server's history was
 * restored (its generation changed): the cursor and revisions mean nothing then.
 */
export function applyLibraryChanges(
  library: FavoriteLibrary,
  page: LibraryChangesWire
): FavoriteLibrary | 'resnapshot' {
  if (
    library.historyGeneration &&
    page.history_generation &&
    page.history_generation !== library.historyGeneration
  )
    return 'resnapshot';
  const favorites = new Map(library.favorites);
  for (const change of page.changes) {
    if (!change.target) continue;
    if (change.change_type === 'favorite_added')
      decide(favorites, change.target, true, change.favorite_id, change.revision);
    else if (change.change_type === 'favorite_removed')
      decide(favorites, change.target, false, undefined, change.revision);
  }
  return {
    favorites,
    cursor: page.next_cursor,
    revision: Math.max(library.revision, page.library_revision),
    historyGeneration: page.history_generation || library.historyGeneration,
  };
}

/**
 * A batch's answers applied. The canonical favorite ID wins over the one sent:
 * another device may have favorited the same target first. The cursor stays
 * where it was, so the next pull still reads every change since.
 */
export function applyMutationResults(
  library: FavoriteLibrary,
  response: FavoriteMutationBatchResponseWire
): FavoriteLibrary {
  const favorites = new Map(library.favorites);
  for (const result of response.results) {
    const present = result.desired_state === 'favorite';
    decide(
      favorites,
      result.target,
      present,
      result.canonical_favorite_id ?? result.submitted_favorite_id ?? undefined,
      result.library_revision
    );
  }
  return { ...library, favorites };
}

/**
 * A show page's heart, as the apps have it: it saves the tape on screen, and the
 * show counts as a favorite (and is taken out) through the show itself, any
 * of its tapes, or any of their tracks.
 */
export function showFavorite(
  showId: string,
  sourceId: string,
  sources: { id: string; sets?: { tracks?: { id: string }[] | null }[] | null }[]
): { target: FavoriteTarget; also: FavoriteTarget[] } {
  const also: FavoriteTarget[] = [{ kind: 'show', id: showId }];
  for (const source of sources) {
    if (source.id !== sourceId) also.push({ kind: 'source', id: source.id });
    for (const set of source.sets ?? [])
      for (const track of set.tracks ?? []) also.push({ kind: 'track', id: track.id });
  }
  return { target: { kind: 'source', id: sourceId }, also };
}

/**
 * The target a catalog v4 ID names: its prefix is its kind (`imported_song_…`
 * before `song_…`). Undefined for an ID of no favorite kind.
 */
export function favoriteTargetFor(id: string): FavoriteTarget | undefined {
  const kind = [...FAVORITE_TARGET_KINDS]
    .sort((a, b) => b.length - a.length)
    .find((k) => id.startsWith(`${k}_`));
  return kind && { kind, id };
}
