import CollectionExplore, {
  collectionMetadata,
} from '@/features/collection-explore/CollectionExplore';
import { getSegmentParams } from '@timber-js/app/server';
import { SEGMENT_PATH } from './$segment';

/** A collection's performers, busiest first. */
export default async function CollectionArtistsPage() {
  const { collectionSlug } = getSegmentParams(SEGMENT_PATH);
  return <CollectionExplore collectionSlug={collectionSlug} view="artists" />;
}

export const metadata = async () => {
  const { collectionSlug } = getSegmentParams(SEGMENT_PATH);
  return collectionMetadata(collectionSlug, 'artists');
};
