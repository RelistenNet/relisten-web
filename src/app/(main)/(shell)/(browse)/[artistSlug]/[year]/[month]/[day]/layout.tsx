import BrowseColumn from '@/features/browse/BrowseColumn';
import { TapeFavoriteButton } from '@/favorites/FavoriteButton';
import {
  loadArtistName,
  loadBrowseSubject,
  loadCollectionShow,
  loadShow,
} from '@/features/browse/load';
import {
  collectionShowQuery,
  collectionShowSearchParams,
  fromShowParam,
} from '@/lib/searchParams/collectionShowSearchParam';
import { href } from '@timber-js/app/routes';
import TapesColumn from '@/ui/shows/TapesColumn';
import TrackList from '@/player/PlayingTrackList';
import { songsProjection, tapesProjection } from '@/lib/showProjection';
import { createShowDate } from '@/lib/utils';
import { getSegmentParams, type LayoutOptions } from '@timber-js/app/server';
import { ReactNode } from 'react';
import { SEGMENT_PATH } from './$segment';

// The show's songs and tapes columns, keyed on the date and, for a collection,
// which of the date's shows (`?show=`). Switching tapes (`?source=`) is picked
// client-side, and picking a song is a deeper segment, so both skip this layout
// without rendering it.
export const layoutOptions = {
  key: {
    segmentParams: ['artistSlug', 'year', 'month', 'day'],
    searchParams: collectionShowSearchParams,
  },
} satisfies LayoutOptions;

export default async function ShowLayout({ children }: { children: ReactNode }) {
  const { artistSlug, year, month, day } = getSegmentParams(SEGMENT_PATH);
  // The slug can name a collection: the date's show is one of its performers'.
  if ((await loadBrowseSubject(artistSlug))?.kind === 'collection') {
    const showId = fromShowParam((await collectionShowSearchParams.get()).show);
    const { show, performer, shared } = await loadCollectionShow(
      artistSlug,
      createShowDate(year, month, day),
      showId
    );
    const date = { year, month, day };
    // Links name the show only when the date has others.
    const pick = shared ? show.id : undefined;
    return (
      <>
        <BrowseColumn>
          <TrackList
            artistSlug={performer.slug}
            artistName={performer.name}
            {...date}
            show={songsProjection(show)}
            inCollection={{ slug: artistSlug, showId: pick }}
          />
        </BrowseColumn>
        <BrowseColumn>
          <TapesColumn
            artistSlug={performer.slug}
            {...date}
            show={tapesProjection(show)}
            tapeActions={(source) => <TapeFavoriteButton sourceId={source.id} />}
            hrefFor={(source) =>
              href(
                '/[artistSlug]/[year]/[month]/[day]',
                { artistSlug, ...date },
                collectionShowQuery({ show: pick, source: source.top ? undefined : source.id })
              )
            }
          />
        </BrowseColumn>
        {children}
      </>
    );
  }
  const [show, artistName] = await Promise.all([
    loadShow(artistSlug, createShowDate(year, month, day)),
    loadArtistName(artistSlug),
  ]);
  return (
    <>
      <BrowseColumn>
        {show && (
          <TrackList
            artistSlug={artistSlug}
            artistName={artistName}
            year={year}
            month={month}
            day={day}
            show={songsProjection(show)}
          />
        )}
      </BrowseColumn>
      <BrowseColumn>
        {show && (
          <TapesColumn
            artistSlug={artistSlug}
            year={year}
            month={month}
            day={day}
            show={tapesProjection(show)}
            tapeActions={(source) => <TapeFavoriteButton sourceId={source.id} />}
          />
        )}
      </BrowseColumn>
      {children}
    </>
  );
}
