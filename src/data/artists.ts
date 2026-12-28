import 'server-only';

import { deny } from '@timber-js/app/server';
import { RelistenApiError, unwrap } from '@/api/fetcher';
import {
  getApiV4Artists,
  getApiV4ArtistsArtistId,
  getApiV4ArtistsArtistIdSongs,
  getApiV4ArtistsArtistIdVenues,
  getApiV4ArtistsArtistIdYears,
  postApiV4CatalogResolve,
} from '@/api/generated/client';
import type { Artist, SongListItem, VenueListItem, YearSummary } from '@/domain/types';
import { toArtist, toYearSummary, venueLocation } from './adapters';
import { defineResource, MINUTES } from './resource';

// Artists and their per-artist lists (years, songs, venues).

type ArtistDirectory = {
  artists: Artist[];
  bySlug: Map<string, Artist>;
  byId: Map<string, Artist>;
};

function index(artists: Artist[]): ArtistDirectory {
  const bySlug = new Map<string, Artist>();
  const byId = new Map<string, Artist>();
  for (const artist of artists) {
    bySlug.set(artist.slug, artist);
    byId.set(artist.id, artist);
  }
  return { artists, bySlug, byId };
}

/**
 * Every listed artist, for slug → id lookups and joins (rows carry only artist
 * ids). It leaves out the search-only ones, most of the archive: a page about one
 * artist or show goes through findArtistBySlug, findArtistById or artistsById,
 * which ask the API for those.
 * Loads once per process; concurrent first requests share that one fetch.
 */
const directory = defineResource({
  name: 'artist-directory',
  ttl: 5 * MINUTES,
  load: () => unwrap(getApiV4Artists({ include_autocreated: true })),
  slim: (artists) => index(artists.flatMap((a) => toArtist(a) ?? [])),
});

export const getArtistDirectory = () => directory.get();

/**
 * One artist by id, including the search-only ones the directory leaves out (a
 * collection's performers). Missing is RelistenApiError, as for any resource.
 */
export const artistById = defineResource({
  name: 'artist',
  ttl: 30 * MINUTES,
  load: (artistId: string) => unwrap(getApiV4ArtistsArtistId(artistId)),
  slim: (a): Artist => {
    const artist = toArtist(a);
    if (!artist) throw new RelistenApiError(404);
    return artist;
  },
});

/** An artist by id: from the directory, else the API (a search-only one). */
export async function findArtistById(artistId: string): Promise<Artist> {
  return (await getArtistDirectory()).byId.get(artistId) ?? artistById.get(artistId);
}

/** A search-only artist by slug. An unknown slug is cached too, as null: bots repeat them. */
const unlistedBySlug = defineResource({
  name: 'artist-by-slug',
  ttl: 30 * MINUTES,
  load: (slug: string) =>
    unwrap(
      postApiV4CatalogResolve({
        references: [{ kind: 'artist', scheme: 'legacy_slug', id: slug }],
      })
    ),
  slim: ({ entities }): Artist | null =>
    entities.artists?.flatMap((a) => toArtist(a) ?? [])[0] ?? null,
});

/** The artist for a URL slug (search-only ones included), or undefined. */
export async function findArtistBySlug(slug: string | undefined): Promise<Artist | undefined> {
  if (!slug) return undefined;
  const listed = (await getArtistDirectory()).bySlug.get(slug);
  return listed ?? (await unlistedBySlug.get(slug)) ?? undefined;
}

/** The most references the API resolves in one request. */
const RESOLVE_CHUNK = 500;

const unlistedByIds = defineResource({
  name: 'artists-by-id',
  ttl: 30 * MINUTES,
  load: (...ids: string[]) =>
    unwrap(
      postApiV4CatalogResolve({
        references: ids.map((id) => ({ kind: 'artist', scheme: 'v4', id })),
      })
    ),
  slim: ({ entities }): Artist[] => (entities.artists ?? []).flatMap((a) => toArtist(a) ?? []),
});

/**
 * The artists with these ids, search-only ones included, to join rows with. An
 * id the API doesn't know is left out.
 */
export async function artistsById(ids: Iterable<string>): Promise<Map<string, Artist>> {
  const { byId } = await getArtistDirectory();
  const found = new Map<string, Artist>();
  const unlisted: string[] = [];
  for (const id of new Set(ids)) {
    const artist = byId.get(id);
    if (artist) found.set(id, artist);
    else unlisted.push(id);
  }
  // Sorted, so the same artists share a cache entry whatever order rows come in.
  unlisted.sort();
  const chunks: string[][] = [];
  for (let i = 0; i < unlisted.length; i += RESOLVE_CHUNK) {
    chunks.push(unlisted.slice(i, i + RESOLVE_CHUNK));
  }
  const resolved = await Promise.all(chunks.map((chunk) => unlistedByIds.get(...chunk)));
  for (const artist of resolved.flat()) found.set(artist.id, artist);
  return found;
}

/** The v4 artist id for a URL slug; 404s for an unknown artist. */
export async function artistIdForSlug(slug: string | undefined): Promise<string> {
  const artist = await findArtistBySlug(slug);
  if (!artist) deny(404);
  return artist.id;
}

export const years = defineResource({
  name: 'years',
  ttl: 5 * MINUTES,
  load: (artistId: string) => unwrap(getApiV4ArtistsArtistIdYears(artistId)),
  slim: (list): YearSummary[] => list.flatMap((y) => toYearSummary(y) ?? []),
});

/** Songs: v4 mixes matched songs with songs only known from imported setlists. Slugless songs can't be linked, so they're dropped. */
export const songs = defineResource({
  name: 'songs',
  ttl: 5 * MINUTES,
  load: (artistId: string) => unwrap(getApiV4ArtistsArtistIdSongs(artistId)),
  slim: (entries): SongListItem[] =>
    entries.flatMap((e): SongListItem[] => {
      if (e.song) {
        if (!e.song.slug) return [];
        return [
          {
            id: e.song.id,
            slug: e.song.slug,
            name: e.song.name ?? undefined,
            showCount: e.song.matched_show_count,
          },
        ];
      }
      if (e.imported_song) {
        if (!e.imported_song.slug) return [];
        return [
          {
            id: e.imported_song.id,
            slug: e.imported_song.slug,
            name: e.imported_song.name ?? undefined,
            showCount: e.imported_song.setlist_show_count,
            canonicalId: e.imported_song.normalized_song_id ?? undefined,
          },
        ];
      }
      return [];
    }),
});

/**
 * Venues an artist played. Canonical venues link by slug; venues known only
 * from imported setlists link by id (their slugs can collide with canonical ones).
 * Slugless canonical venues can't be linked, so they're dropped.
 */
export const venues = defineResource({
  name: 'venues',
  ttl: 5 * MINUTES,
  load: (artistId: string) => unwrap(getApiV4ArtistsArtistIdVenues(artistId)),
  slim: (entries): VenueListItem[] =>
    entries.flatMap((e): VenueListItem[] => {
      const av = e.artist_venue;
      if (av) {
        if (!av.venue.slug) return [];
        return [
          {
            id: av.id,
            slug: av.venue.slug,
            name: av.venue.name ?? undefined,
            location: venueLocation(av.venue),
            showCount: av.artist_show_count,
          },
        ];
      }
      const iv = e.imported_venue;
      if (iv) {
        return [
          {
            id: iv.id,
            slug: iv.id,
            name: iv.name ?? undefined,
            location: iv.location ?? undefined,
            showCount: iv.show_count,
          },
        ];
      }
      return [];
    }),
});
