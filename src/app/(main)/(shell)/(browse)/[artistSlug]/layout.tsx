import BrowseColumn from '@/features/browse/BrowseColumn';
import CollectionYearsColumn from '@/features/browse/CollectionYearsColumn';
import { loadBrowseSubject, loadRandomShow } from '@/features/browse/load';
import YearsColumn from '@/features/browse/YearsColumn';
import { splitShowDate } from '@/lib/utils';
import { getSegmentParams, type LayoutOptions } from '@timber-js/app/server';
import { ReactNode } from 'react';
import { SEGMENT_PATH } from './$segment';

// The years column. 'document', keyed on the artist and the year below it: a
// new year (or none) re-renders it, a new show within a year skips it.
export const layoutOptions = {
  key: { segmentParams: ['artistSlug', 'year'] },
} satisfies LayoutOptions;

export default async function ArtistLayout({ children }: { children: ReactNode }) {
  const { artistSlug, year } = getSegmentParams(SEGMENT_PATH);
  // The slug can name a collection: its years instead (docs/collections.md).
  if ((await loadBrowseSubject(artistSlug))?.kind === 'collection') {
    return (
      <>
        <BrowseColumn>
          <CollectionYearsColumn collectionSlug={artistSlug} activeYear={year} />
        </BrowseColumn>
        {children}
      </>
    );
  }
  // With no year in the URL the page shows a random show (request-cached, so
  // the same one); mark its year. A refresh for a new one re-renders this too.
  const randomShow = year ? undefined : await loadRandomShow(artistSlug);
  return (
    <>
      <BrowseColumn>
        <YearsColumn
          artistSlug={artistSlug}
          activeYear={randomShow ? splitShowDate(randomShow.date).year : undefined}
        />
      </BrowseColumn>
      {children}
    </>
  );
}
