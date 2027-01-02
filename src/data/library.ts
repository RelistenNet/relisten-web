import 'server-only';

import { cache as requestCache } from 'react';
import { deny } from '@timber-js/app/server';
import { unwrap } from '@/api/fetcher';
import { postApiV4CatalogResolve } from '@/api/generated/client';
import type { CatalogReferenceRequest } from '@/api/generated/model';
import {
  type FavoriteSnapshotWire,
  type FavoriteTarget,
  type FavoriteTargetKind,
  isFavoriteTargetKind,
} from '@/domain/favorites';
import type { LibrarySnapshotWire } from '@/domain/playlists';
import type { ShowSummary } from '@/domain/types';
import { sessionCookie } from '@/lib/session/sessionCookie';
import { venueLocation } from './adapters';
import { artistsById } from './artists';
import { isUserServiceOutage, UserServiceError, userServiceFetch } from './session';
import { toShowSummary } from './summaries';

// The listener's library (docs/favorites.md): their favorites and playlists, in
// one User Service snapshot. Per-user, so never cached across requests: one
// read per request, keyed on the session token as getCurrentUser is.

type LibrarySnapshot = LibrarySnapshotWire & FavoriteSnapshotWire;

const snapshotForSession = requestCache(async (_token: string): Promise<LibrarySnapshot | null> => {
  const path = '/api/user/v1/library/snapshot';
  // A GET needs no CSRF cookie, and not reading it keeps the shell layout (which
  // starts this read) keyed on the session cookie alone.
  const res = await userServiceFetch(path, {}, null);
  if (res.status === 401) return null;
  if (!res.ok) throw new UserServiceError(res.status, path);
  return (await res.json()) as LibrarySnapshot;
});

/**
 * The signed-in listener's library snapshot, or null when signed out. Throws when
 * the User Service is down or erroring.
 */
export async function getLibrarySnapshot(): Promise<LibrarySnapshot | null> {
  const token = sessionCookie.get();
  return token ? snapshotForSession(token) : null;
}

/** The favorites part, for seeding the browser's store. Null when signed out. */
export async function getFavoriteSnapshot(): Promise<FavoriteSnapshotWire | null> {
  const snapshot = await getLibrarySnapshot();
  if (!snapshot) return null;
  const { contract_version, library_revision, next_cursor, favorites, history_generation } =
    snapshot;
  return { contract_version, library_revision, next_cursor, favorites, history_generation };
}

// --- The Favorites page -------------------------------------------------------

/** One favorite, as the Favorites page lists it. Missing fields: the catalog no longer has it. */
export type LibraryEntry = {
  target: FavoriteTarget;
  name?: string;
  detail?: string;
  artistSlug?: string;
  artistName?: string;
  /** A song's or a venue's page slug. */
  slug?: string;
};

/** A show on the Favorites page: favorited itself, or through one of its tapes or tracks. */
export type LibraryShow = {
  show: ShowSummary;
  artistSlug?: string;
  artistName?: string;
  /** Set when the show itself is a favorite. */
  target?: FavoriteTarget;
  /** Favorited tapes of it. */
  sources: FavoriteTarget[];
  tracks: (LibraryEntry & { songSlug?: string })[];
};

export type LibraryView = {
  artists: LibraryEntry[];
  shows: LibraryShow[];
  songs: LibraryEntry[];
  venues: LibraryEntry[];
  tours: LibraryEntry[];
  /** Favorites the catalog no longer has (or kinds the web doesn't list). */
  unavailable: FavoriteTarget[];
};

/** The most references the API resolves in one request. */
const RESOLVE_CHUNK = 500;

async function resolve(references: CatalogReferenceRequest[]) {
  const chunks: CatalogReferenceRequest[][] = [];
  for (let i = 0; i < references.length; i += RESOLVE_CHUNK) {
    chunks.push(references.slice(i, i + RESOLVE_CHUNK));
  }
  const results = await Promise.all(
    chunks.map((chunk) => unwrap(postApiV4CatalogResolve({ references: chunk })))
  );
  return results.map((r) => r.entities);
}

// Playlists are favorited in the apps' own way (follows); the Favorites page leaves them to My Playlists.
const RESOLVED: Exclude<FavoriteTargetKind, 'playlist'>[] = [
  'artist',
  'show',
  'source',
  'track',
  'song',
  'imported_song',
  'venue',
  'imported_venue',
  'tour',
];

/**
 * The Favorites page: every favorite, joined with the catalog. Shows gather their
 * favorited tapes and tracks, as the apps count them. Newest favorites first.
 */
export async function getLibraryView(snapshot: FavoriteSnapshotWire): Promise<LibraryView> {
  const favorites = [...snapshot.favorites]
    .filter((f) => isFavoriteTargetKind(f.target.kind))
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  const references = favorites.flatMap(({ target }): CatalogReferenceRequest[] =>
    (RESOLVED as string[]).includes(target.kind)
      ? [{ kind: target.kind as CatalogReferenceRequest['kind'], scheme: 'v4', id: target.id }]
      : []
  );
  const entities = await resolve(references);

  const shows = new Map<string, ShowSummary>();
  const sources = new Map<string, { showId: string }>();
  const tracks = new Map<string, { showId: string; title?: string; slug?: string }>();
  const named = new Map<
    string,
    { name?: string; artistId?: string; detail?: string; slug?: string }
  >();
  for (const e of entities) {
    for (const s of e.shows ?? []) {
      const show = toShowSummary(s);
      if (show) shows.set(show.id, show);
    }
    for (const s of e.sources ?? []) sources.set(s.id, { showId: s.show_id });
    for (const t of e.tracks ?? [])
      tracks.set(t.id, {
        showId: t.show_id,
        title: t.title ?? undefined,
        slug: t.slug ?? undefined,
      });
    for (const a of e.artists ?? []) named.set(a.id, { name: a.name ?? undefined, artistId: a.id });
    for (const s of e.songs ?? [])
      named.set(s.id, {
        name: s.name ?? undefined,
        artistId: s.artist_id,
        slug: s.slug ?? undefined,
      });
    for (const s of e.imported_songs ?? [])
      named.set(s.id, {
        name: s.name ?? undefined,
        artistId: s.artist_id,
        slug: s.slug ?? undefined,
      });
    for (const v of e.venues ?? [])
      named.set(v.id, {
        name: v.name ?? undefined,
        detail: venueLocation(v) || undefined,
        slug: v.slug ?? undefined,
      });
    // An imported venue's page is under its id (see IMPORTED_VENUE_PREFIX).
    for (const v of e.imported_venues ?? [])
      named.set(v.id, {
        name: v.name ?? undefined,
        artistId: v.artist_id,
        detail: v.location ?? undefined,
        slug: v.id,
      });
    for (const t of e.tours ?? [])
      named.set(t.id, {
        name: t.name ?? undefined,
        artistId: t.artist_id,
        detail: [t.start_date, t.end_date].filter(Boolean).join(' – ') || undefined,
      });
  }

  // A tape's or track's show isn't always in the answer: ask for the missing ones.
  const missingShows = new Set<string>();
  for (const { showId } of [...sources.values(), ...tracks.values()])
    if (!shows.has(showId)) missingShows.add(showId);
  if (missingShows.size > 0) {
    for (const e of await resolve(
      [...missingShows].map((id) => ({ kind: 'show' as const, scheme: 'v4' as const, id }))
    ))
      for (const s of e.shows ?? []) {
        const show = toShowSummary(s);
        if (show) shows.set(show.id, show);
      }
  }

  const artists = await artistsById([
    ...[...shows.values()].map((s) => s.artistId),
    ...[...named.values()].flatMap((n) => (n.artistId ? [n.artistId] : [])),
  ]);
  const entry = (target: FavoriteTarget): LibraryEntry => {
    const n = named.get(target.id);
    const artist = n?.artistId ? artists.get(n.artistId) : undefined;
    return {
      target,
      name: n?.name,
      detail: n?.detail,
      slug: n?.slug,
      artistSlug: artist?.slug,
      artistName: artist?.name,
    };
  };

  const view: LibraryView = {
    artists: [],
    shows: [],
    songs: [],
    venues: [],
    tours: [],
    unavailable: [],
  };
  const byShow = new Map<string, LibraryShow>();
  const showFor = (showId: string): LibraryShow | undefined => {
    const show = shows.get(showId);
    if (!show) return undefined;
    let row = byShow.get(showId);
    if (!row) {
      const artist = artists.get(show.artistId);
      row = { show, artistSlug: artist?.slug, artistName: artist?.name, sources: [], tracks: [] };
      byShow.set(showId, row);
      view.shows.push(row);
    }
    return row;
  };

  for (const { target } of favorites) {
    switch (target.kind) {
      case 'show': {
        const row = showFor(target.id);
        if (row) row.target = target;
        else view.unavailable.push(target);
        break;
      }
      case 'source': {
        const source = sources.get(target.id);
        const row = source ? showFor(source.showId) : undefined;
        if (row) row.sources.push(target);
        else view.unavailable.push(target);
        break;
      }
      case 'track': {
        const track = tracks.get(target.id);
        const row = track ? showFor(track.showId) : undefined;
        if (row && track) row.tracks.push({ target, name: track.title, songSlug: track.slug });
        else view.unavailable.push(target);
        break;
      }
      case 'playlist':
        break;
      default: {
        const e = entry(target);
        if (e.name === undefined) {
          view.unavailable.push(target);
          break;
        }
        if (target.kind === 'artist') view.artists.push(e);
        else if (target.kind === 'song' || target.kind === 'imported_song') view.songs.push(e);
        else if (target.kind === 'venue' || target.kind === 'imported_venue') view.venues.push(e);
        else view.tours.push(e);
      }
    }
  }
  return view;
}

/**
 * For the Favorites page's read's `.catch`: a User Service outage is a 503, with the
 * page's shell and a way to try again (`(content)/503.tsx`). Anything else is
 * rethrown as it was.
 */
export function denyIfLibraryUnavailable(err: unknown): never {
  if (isUserServiceOutage(err))
    deny(503, { dangerouslyPassData: { title: 'Your favorites aren’t available right now' } });
  throw err;
}
