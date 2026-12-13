import BrowseColumn from '@/features/browse/BrowseColumn';
import { loadRandomShow } from '@/features/browse/load';
import RandomShowColumns from '@/features/browse/RandomShowColumns';
import YearsColumn from '@/features/browse/YearsColumn';
import { DEFAULT_ARTIST_SLUG } from '@/lib/defaultArtist';
import { splitShowDate } from '@/lib/utils';

// The browse root (/) browses the default artist. Its years column marks the
// random show's year (the request-cached show RandomShowColumns renders).
export default async function HomePage() {
  const show = await loadRandomShow(DEFAULT_ARTIST_SLUG);
  return (
    <>
      <BrowseColumn>
        <YearsColumn
          artistSlug={DEFAULT_ARTIST_SLUG}
          activeYear={show ? splitShowDate(show.date).year : undefined}
        />
      </BrowseColumn>
      <RandomShowColumns artistSlug={DEFAULT_ARTIST_SLUG} />
    </>
  );
}
