import BrowseColumn from '@/features/browse/BrowseColumn';
import CollectionShowsColumn from '@/features/browse/CollectionShowsColumn';
import { getSegmentParams } from '@timber-js/app/server';
import { ReactNode } from 'react';
import { SEGMENT_PATH } from './$segment';

// A collection's shows column for the year, keyed by default on its params.
export default function CollectionYearLayout({ children }: { children: ReactNode }) {
  const { collectionSlug, year } = getSegmentParams(SEGMENT_PATH);
  return (
    <>
      <BrowseColumn>
        <CollectionShowsColumn collectionSlug={collectionSlug} year={year} />
      </BrowseColumn>
      {children}
    </>
  );
}
