import BrowseColumn from '@/features/browse/BrowseColumn';
import { collectionBySlug } from '@/data/collections';
import { getSegmentParams } from '@timber-js/app/server';
import { SEGMENT_PATH } from './$segment';

// /collections/{slug}: no year picked yet, so the shows, songs, tapes and main
// columns are empty.
export default async function CollectionPage() {
  // A real 404 for an unknown collection, before the shell flushes.
  await collectionBySlug.orDeny(getSegmentParams(SEGMENT_PATH).collectionSlug);
  return (
    <>
      <BrowseColumn />
      <BrowseColumn />
      <BrowseColumn />
      <BrowseColumn />
    </>
  );
}

export const metadata = async () => {
  const { collectionSlug } = getSegmentParams(SEGMENT_PATH);
  const collection = await collectionBySlug.get(collectionSlug).catch(() => undefined);
  return collection ? { title: collection.name } : {};
};
