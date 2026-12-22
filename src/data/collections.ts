import 'server-only';

import { RelistenApiError, unwrap } from '@/api/fetcher';
import {
  getApiV4Collections,
  getApiV4CollectionsBySlugSlug,
  getApiV4CollectionsIdArtists,
  getApiV4CollectionsIdShows,
  getApiV4CollectionsIdYears,
  getApiV4CollectionsIdYearsYear,
} from '@/api/generated/client';
import type { Collection } from '@/domain/types';
import { toCollection, toCollectionArtist, toCollectionYear } from './adapters';
import { defineResource, MINUTES, pathParam } from './resource';
import { toBrowseShowSummaries, toShowSummaries } from './summaries';

// Curated collections: shows from several performers. URLs name a collection
// by slug; its artists, years and shows are read by id (docs/collections.md).
// Which shows belong to a collection is the API's answer, never stored here.

/** Every collection. */
export const collections = defineResource({
  name: 'collections',
  ttl: 30 * MINUTES,
  load: () => unwrap(getApiV4Collections()),
  slim: (list): Collection[] => list.flatMap((c) => toCollection(c) ?? []),
});

/** A collection by its URL slug; unknown (or without shows) is missing, a 404 for pages. */
export const collectionBySlug = defineResource({
  name: 'collection',
  ttl: 5 * MINUTES,
  load: (slug: string) => unwrap(getApiV4CollectionsBySlugSlug(pathParam(slug))),
  slim: (c): Collection => {
    const collection = toCollection(c);
    if (!collection) throw new RelistenApiError(404);
    return collection;
  },
});

/** Its years, oldest first, as the API orders them. */
export const collectionYears = defineResource({
  name: 'collection-years',
  ttl: 5 * MINUTES,
  load: (collectionId: string) => unwrap(getApiV4CollectionsIdYears(collectionId)),
  slim: (years) => years.flatMap((y) => toCollectionYear(y) ?? []),
});

/** Its performers. */
export const collectionArtists = defineResource({
  name: 'collection-artists',
  ttl: 5 * MINUTES,
  load: (collectionId: string) => unwrap(getApiV4CollectionsIdArtists(collectionId)),
  slim: (artists) => artists.flatMap((a) => toCollectionArtist(a) ?? []),
});

/**
 * Every show in the collection, across its years (3,828 for Aadam Jacobs: one
 * request, cached slim; a page's table slices it).
 */
export const collectionShows = defineResource({
  name: 'collection-shows',
  ttl: 30 * MINUTES,
  load: (collectionId: string) => unwrap(getApiV4CollectionsIdShows(collectionId)),
  slim: (shows) => toShowSummaries(shows),
});

/**
 * A year's shows, by date, each with its performer's `artistId`. `performer`
 * (an artist id, or '' for all) narrows them to one.
 */
export const collectionYearShows = defineResource({
  name: 'collection-year-shows',
  ttl: 5 * MINUTES,
  load: (collectionId: string, year: number, performer: string) =>
    unwrap(
      getApiV4CollectionsIdYearsYear(
        collectionId,
        year,
        // A query value: the client's URLSearchParams encodes it.
        performer ? { performer } : undefined
      )
    ),
  slim: (shows) => toBrowseShowSummaries(shows),
});
