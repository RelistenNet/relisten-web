'use client';

import { createContext, use, useState } from 'react';
import type { Collection } from '@/domain/types';
import { fromArtistRow, type ArtistListItem, type ArtistRow } from '@/lib/artistRows';

// The primary artists and the collections, for everything that lists artists:
// the artist pickers and the browse view's artists column.

/** What lists show of a collection (docs/collections.md). */
export type CollectionRow = Pick<Collection, 'slug' | 'name' | 'showCount' | 'artistCount'>;

const PrimaryArtistsContext = createContext<ArtistListItem[] | null>(null);
const CollectionsContext = createContext<CollectionRow[]>([]);

export function PrimaryArtistsProvider({
  rows,
  collections,
  children,
}: {
  /** Sent with the document only; absent in RSC payloads. */
  rows?: ArtistRow[];
  /** Likewise: listed after the featured artists, in the column and the pickers. */
  collections?: CollectionRow[];
  children: React.ReactNode;
}) {
  // In the root layout this mounts once per document, and only the document
  // sends rows (RSC payloads omit them): keep the first, ignore the rest.
  const [artists] = useState(() => {
    // Mounting from an RSC payload (no rows) means the document's rows are lost.
    if (!rows) throw new Error('PrimaryArtistsProvider mounted without rows');
    return rows.map(fromArtistRow);
  });

  const [collectionRows] = useState(() => collections ?? []);

  return (
    <PrimaryArtistsContext value={artists}>
      <CollectionsContext value={collectionRows}>{children}</CollectionsContext>
    </PrimaryArtistsContext>
  );
}

/** The collections, as the page loaded them (none if the API failed). */
export const useCollections = (): CollectionRow[] => use(CollectionsContext);

/** The primary artists, in the server's order. */
export function usePrimaryArtists(): ArtistListItem[] {
  const artists = use(PrimaryArtistsContext);
  if (!artists) throw new Error('usePrimaryArtists needs a <PrimaryArtists> above it');
  return artists;
}
