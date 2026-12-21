import BrowseColumn from '@/features/browse/BrowseColumn';
import CollectionYearsColumn from '@/features/browse/CollectionYearsColumn';
import { getSegmentParams, type LayoutOptions } from '@timber-js/app/server';
import { ReactNode } from 'react';
import { SEGMENT_PATH } from './$segment';

// A collection's years column, as an artist's (../[artistSlug]/layout.tsx):
// keyed on the collection and the year below it, so a new year re-renders it.
export const layoutOptions = {
  key: { segmentParams: ['collectionSlug', 'year'] },
} satisfies LayoutOptions;

export default function CollectionLayout({ children }: { children: ReactNode }) {
  const { collectionSlug, year } = getSegmentParams(SEGMENT_PATH);
  return (
    <>
      <BrowseColumn>
        <CollectionYearsColumn collectionSlug={collectionSlug} activeYear={year} />
      </BrowseColumn>
      {children}
    </>
  );
}
