import BrowseColumn from '@/features/browse/BrowseColumn';
import { collectionBySlug } from '@/data/collections';
import { getSegmentParams } from '@timber-js/app/server';
import { SEGMENT_PATH } from './$segment';

// /collections/{slug}/{year}: no show picked yet, so the songs, tapes and main
// columns are empty.
export default function CollectionYearPage() {
  return (
    <>
      <BrowseColumn />
      <BrowseColumn />
      <BrowseColumn />
    </>
  );
}

export const metadata = async () => {
  const { collectionSlug, year } = getSegmentParams(SEGMENT_PATH);
  const collection = await collectionBySlug.get(collectionSlug).catch(() => undefined);
  return collection ? { title: [year, collection.name].join(' | ') } : {};
};
