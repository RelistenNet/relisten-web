import { METADATA_BASE } from '@/lib/constants';
import RelistenAPI from '@/lib/RelistenAPI';
import { createShowDate } from '@/lib/utils';
import { getSegmentParams } from '@timber-js/app/server';
import { SEGMENT_PATH } from './$segment';

export default () => null;

export const metadata = async () => {
  const params = getSegmentParams(SEGMENT_PATH);
  const artistSlug = params?.artistSlug as string | undefined;
  const year = params?.year as string | undefined;
  const month = params?.month as string | undefined;
  const day = params?.day as string | undefined;
  if (!artistSlug || !year || !month || !day) return {};

  const artists = await RelistenAPI.fetchAllArtists();
  const name = artists?.find((a) => a.slug === artistSlug)?.name;

  if (!name) return {};

  const show = await RelistenAPI.fetchShow(artistSlug, year, createShowDate(year, month, day));

  return {
    title: [createShowDate(year, month, day), name].join(' | '),
    description: [show?.venue?.name, show?.venue?.location].filter((x) => x).join(' '),
    openGraph: {
      images: show?.uuid
        ? [
            {
              url: `${METADATA_BASE.origin}/album-art/${show.uuid}.png`,
              width: 550,
              height: 550,
            },
          ]
        : [],
    },
  };
};
