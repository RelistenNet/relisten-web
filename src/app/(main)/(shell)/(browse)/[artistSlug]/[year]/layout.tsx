import BrowseColumn from '@/features/browse/BrowseColumn';
import CollectionShowsColumn from '@/features/browse/CollectionShowsColumn';
import { loadBrowseSubject } from '@/features/browse/load';
import ShowsColumn from '@/features/browse/ShowsColumn';
import { getSegmentParams } from '@timber-js/app/server';
import { ReactNode } from 'react';
import { SEGMENT_PATH } from './$segment';

// The shows column, keyed by default on artistSlug and year.
// A collection's (the slug can name one) lists each show with its performer.
export default async function YearLayout({ children }: { children: ReactNode }) {
  const { artistSlug, year } = getSegmentParams(SEGMENT_PATH);
  const isCollection = (await loadBrowseSubject(artistSlug))?.kind === 'collection';
  return (
    <>
      <BrowseColumn>
        {isCollection ? (
          <CollectionShowsColumn collectionSlug={artistSlug} year={year} />
        ) : (
          <ShowsColumn artistSlug={artistSlug} year={year} />
        )}
      </BrowseColumn>
      {children}
    </>
  );
}
