import BrowseColumn from '@/features/browse/BrowseColumn';
import { loadBrowseSubject, loadCollectionShow, loadShow } from '@/features/browse/load';
import {
  collectionShowSearchParams,
  fromShowParam,
} from '@/lib/searchParams/collectionShowSearchParam';
import { METADATA_BASE } from '@/lib/constants';
import { createShowDate } from '@/lib/utils';
import { getSegmentParams } from '@timber-js/app/server';
import { SEGMENT_PATH } from './$segment';

// The show layout renders its columns; the main column is empty until a song is picked.
export default () => <BrowseColumn />;

export const metadata = async () => {
  const params = getSegmentParams(SEGMENT_PATH);
  const artistSlug = params?.artistSlug as string | undefined;
  const year = params?.year as string | undefined;
  const month = params?.month as string | undefined;
  const day = params?.day as string | undefined;
  if (!artistSlug || !year || !month || !day) return {};

  const subject = await loadBrowseSubject(artistSlug);
  if (!subject) return {};
  const date = createShowDate(year, month, day);
  // A collection's show is its performer's: "1990-03-01 | Jerry Garcia Band | Relisten".
  const { show, name } =
    subject.kind === 'collection'
      ? await loadCollectionShow(
          artistSlug,
          date,
          fromShowParam((await collectionShowSearchParams.get()).show)
        ).then(({ show, performer }) => ({ show, name: performer.name }))
      : { show: await loadShow(artistSlug, date), name: subject.artist.name };

  return {
    title: [createShowDate(year, month, day), name].join(' | '),
    description: [show?.venue?.name, show?.venue?.location].filter((x) => x).join(' '),
    openGraph: {
      images: show?.id
        ? [
            {
              url: `${METADATA_BASE.origin}/album-art/${show.id}.png`,
              width: 550,
              height: 550,
            },
          ]
        : [],
    },
  };
};
