import RandomShowColumns from '@/features/browse/RandomShowColumns';
import BrowseColumn from '@/features/browse/BrowseColumn';
import { loadBrowseSubject } from '@/features/browse/load';
import { getSegmentParams } from '@timber-js/app/server';
import { SEGMENT_PATH } from './$segment';

// /{artist}: a random show of the artist fills the columns after its years.
// /{collection}: no year picked yet, so they're empty.
export default async function Page() {
  const { artistSlug } = getSegmentParams(SEGMENT_PATH);
  if ((await loadBrowseSubject(artistSlug))?.kind === 'collection') {
    return (
      <>
        <BrowseColumn />
        <BrowseColumn />
        <BrowseColumn />
        <BrowseColumn />
      </>
    );
  }
  return <RandomShowColumns artistSlug={artistSlug} />;
}

export const metadata = async () => {
  const params = getSegmentParams(SEGMENT_PATH);
  const artistSlug = params?.artistSlug as string | undefined;
  if (!artistSlug) return {};

  const subject = await loadBrowseSubject(artistSlug);
  const name = subject?.kind === 'artist' ? subject.artist.name : subject?.collection.name;

  if (!name) return {};

  return {
    title: name,
  };
};
