import BrowseColumn from '@/features/browse/BrowseColumn';
import { loadBrowseSubject } from '@/features/browse/load';
import { getSegmentParams } from '@timber-js/app/server';
import { SEGMENT_PATH } from './$segment';

// /{artist}/{year}: no show picked yet, so the songs, tapes and main columns
// are empty.
export default function YearPage() {
  return (
    <>
      <BrowseColumn />
      <BrowseColumn />
      <BrowseColumn />
    </>
  );
}

export const metadata = async () => {
  const { artistSlug, year } = getSegmentParams(SEGMENT_PATH);
  if (!artistSlug || !year) return {};
  const subject = await loadBrowseSubject(artistSlug);
  const name = subject?.kind === 'artist' ? subject.artist.name : subject?.collection.name;
  return name ? { title: [year, name].join(' | ') } : {};
};
