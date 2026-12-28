import CollectionExplore, {
  collectionMetadata,
} from '@/features/collection-explore/CollectionExplore';
import { getSegmentParams } from '@timber-js/app/server';
import { SEGMENT_PATH } from './$segment';

/** A collection's page: what it is, when, and its shows by year. */
export default async function CollectionPage() {
  const { collectionSlug } = getSegmentParams(SEGMENT_PATH);
  return <CollectionExplore collectionSlug={collectionSlug} view="shows" />;
}

export const metadata = async () => {
  const { collectionSlug } = getSegmentParams(SEGMENT_PATH);
  return collectionMetadata(collectionSlug, 'shows');
};
