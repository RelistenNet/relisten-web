import { loadArtistName, loadRandomShow } from './load';
import { TapeFavoriteButton } from '@/favorites/FavoriteButton';
import BrowseColumn from './BrowseColumn';
import ShowsColumn from './ShowsColumn';
import TapesColumn from '@/ui/shows/TapesColumn';
import TrackList from '@/player/PlayingTrackList';
import { songsProjection, tapesProjection } from '@/lib/showProjection';
import { splitShowDate } from '@/lib/utils';

/**
 * The shows, songs and tapes columns for a random show of `artistSlug`, and an
 * empty main column: what an artist's browse root shows before a year is
 * picked. Rendered by a page, so it is 'request' (a new show per load).
 */
export default async function RandomShowColumns({ artistSlug }: { artistSlug: string }) {
  const [show, artistName] = await Promise.all([
    loadRandomShow(artistSlug),
    loadArtistName(artistSlug),
  ]);
  if (!show) {
    return (
      <>
        <BrowseColumn />
        <BrowseColumn />
        <BrowseColumn />
        <BrowseColumn />
      </>
    );
  }
  const { year, month, day } = splitShowDate(show.date);
  return (
    <>
      <BrowseColumn>
        <ShowsColumn artistSlug={artistSlug} year={year} activeDate={show.date} />
      </BrowseColumn>
      <BrowseColumn>
        <TrackList
          artistSlug={artistSlug}
          artistName={artistName}
          year={year}
          month={month}
          day={day}
          show={songsProjection(show)}
        />
      </BrowseColumn>
      <BrowseColumn>
        <TapesColumn
          artistSlug={artistSlug}
          year={year}
          month={month}
          day={day}
          show={tapesProjection(show)}
          tapeActions={(source) => <TapeFavoriteButton sourceId={source.id} />}
        />
      </BrowseColumn>
      <BrowseColumn />
    </>
  );
}
