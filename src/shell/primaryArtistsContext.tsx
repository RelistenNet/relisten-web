'use client';

import { createContext, use, useState } from 'react';
import {
  type ArtistListItem,
  type ArtistRow,
  type CollectionRow,
  fromArtistRow,
} from '@/lib/artistRows';

// The primary artists and the collections, for everything that lists artists:
// the artist pickers and the browse view's artists column.

const PrimaryArtistsContext = createContext<ArtistListItem[] | null>(null);
const CollectionsContext = createContext<CollectionRow[]>([]);
const ArchiveCountContext = createContext(0);

export function PrimaryArtistsProvider({
  rows,
  archiveCount,
  collections,
  children,
}: {
  /** Sent with the document only; absent in RSC payloads. */
  rows?: ArtistRow[];
  /** Likewise: the archive list's length, known before the list itself loads. */
  archiveCount?: number;
  /** Likewise: listed among the artists, in the column and the pickers. */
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
  const [archiveTotal] = useState(() => archiveCount ?? 0);

  return (
    <PrimaryArtistsContext value={artists}>
      <CollectionsContext value={collectionRows}>
        <ArchiveCountContext value={archiveTotal}>{children}</ArchiveCountContext>
      </CollectionsContext>
    </PrimaryArtistsContext>
  );
}

/** The collections, as the page loaded them (none if the API failed). */
export const useCollections = (): CollectionRow[] => use(CollectionsContext);

/** How many archive artists there are, as the page loaded them. */
export const useArchiveCount = (): number => use(ArchiveCountContext);

/** The primary artists, in the server's order. */
export function usePrimaryArtists(): ArtistListItem[] {
  const artists = use(PrimaryArtistsContext);
  if (!artists) throw new Error('usePrimaryArtists needs a <PrimaryArtists> above it');
  return artists;
}
