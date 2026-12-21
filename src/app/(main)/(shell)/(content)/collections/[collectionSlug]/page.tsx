import CollectionExplore, {
  collectionMetadata,
} from '@/features/collection-explore/CollectionExplore';
import { collectionExploreSearchParams } from '@/lib/searchParams/collectionExploreSearchParams';
import { getSegmentParams } from '@timber-js/app/server';
import { SEGMENT_PATH } from './$segment';

/** A collection's explore page: what it is, its links, and its performers. */
export default async function CollectionPage() {
  const { collectionSlug } = getSegmentParams(SEGMENT_PATH);
  const { performers } = await collectionExploreSearchParams.get();
  return <CollectionExplore collectionSlug={collectionSlug} allPerformers={performers === 'all'} />;
}

export const metadata = async () => {
  const { collectionSlug } = getSegmentParams(SEGMENT_PATH);
  return collectionMetadata(collectionSlug);
};
