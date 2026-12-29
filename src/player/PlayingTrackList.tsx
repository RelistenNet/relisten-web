'use client';

import type { MouseEvent } from 'react';
import { usePathname } from '@timber-js/app/client';
import { href } from '@timber-js/app/routes';
import { collectionShowQuery } from '@/lib/searchParams/collectionShowSearchParam';
import type { SongsShow, SongsSource, SongsTrack } from '@/lib/showProjection';
import TrackList, { type PlayingTrack, type Props } from '@/ui/shows/TrackList';
import { showPageRoute } from '@/ui/shows/trackHref';
import { playFromTrackList } from './commands';
import { useCurrentItem, useTrackStatuses } from './hooks';
import { showLabel, showTrackItem, songLinks } from './queue/items';
import { ShowQueueActions } from './QueueButtons';
import ShareButton from './ShareButton';
import { SongQueueProvider } from './SongQueue';
import QueueMenu from './QueueMenu';
import { showFavorite } from '@/domain/favorites';
import FavoriteButton from '@/favorites/FavoriteButton';

/**
 * A tape's track list, marking the playing track and its tracks' load states,
 * with a Play next / Add to queue menu on each track (not in embeds, which
 * play one show).
 *
 * Clicking a track plays it from the tape this list already holds. On the
 * show's own pages the click goes no further: the URL follows playback
 * (runtime.ts, followPlayback), so nothing is fetched. Elsewhere (an artist's
 * random show) the row's link still takes the visitor to the show, and the
 * track page finds the track already playing.
 */
export default function PlayingTrackList({
  artistName,
  inCollection,
  ...props
}: Props & {
  show?: SongsShow;
  artistName: string;
  /**
   * A collection's show (/aadam-jacobs/2017/01/21): its URL doesn't name the
   * performer, so playback can't follow it to a track page. A click plays and
   * stays here, and a track's link is this show, on its tape.
   */
  inCollection?: { slug: string; showId?: string };
}) {
  const current = useCurrentItem();
  const statuses = useTrackStatuses();
  const playing: PlayingTrack | null = current
    ? { trackId: current.trackId, sourceId: current.sourceId, statuses }
    : null;

  const { show, artistSlug, trackRoute } = props;
  const pathname = usePathname();
  const canQueue = !!show && !!artistSlug && (trackRoute ?? 'site') === 'site';
  const trackActions = (track: SongsTrack, source: SongsSource) =>
    canQueue && show && artistSlug ? (
      <QueueMenu
        item={showTrackItem({
          show,
          track: { ...track, sourceId: source.id },
          topTape: source.top,
          artistSlug,
          artistName,
        })}
        links={songLinks(artistSlug, track.songs)}
      />
    ) : null;

  // Play Show, Play Next, Add to Queue and Add to Playlist for the tape on screen,
  // as on the show's page (ShowQueueActions reads its tracks from SongQueueProvider).
  const headerActions = (source: SongsSource, showPageHref: string | undefined) =>
    canQueue && show && artistSlug ? (
      <SongQueueProvider
        label={showLabel(artistName, show.date)}
        items={source.sets.flatMap((set) =>
          set.tracks.flatMap((track) => {
            // A track without audio can't be queued.
            const item = showTrackItem({
              show,
              track: { ...track, sourceId: source.id },
              topTape: source.top,
              artistSlug,
              artistName,
            });
            return item ? [item] : [];
          })
        )}
      >
        <ShowQueueActions compact />
        <FavoriteButton
          {...showFavorite(show.id, source.id, show.sources)}
          name={showLabel(artistName, show.date)}
        />
        {showPageHref && (
          // After the header's listens, at the end of its row.
          <ShareButton
            href={showPageHref}
            title={showLabel(artistName, show.date)}
            className="order-last"
          />
        )}
      </SongQueueProvider>
    ) : null;

  const onPlayTrack = (
    event: MouseEvent<HTMLAnchorElement>,
    track: SongsTrack,
    source: SongsSource
  ) => {
    if (!show || !artistSlug || !track.slug) return;
    playFromTrackList({
      show,
      source,
      artistSlug,
      artistName,
      trackSlug: track.slug,
    });
    // The same check followPlayback makes, so a click stays here only where
    // the URL will follow it.
    if (inCollection || showPageRoute(pathname, artistSlug, show.date)) event.preventDefault();
  };

  const { year, month, day } = props;
  // A collection's show links to itself, on a tape: its URL names the
  // collection, and its performer may have no page.
  const collectionShowHref =
    inCollection && year && month && day
      ? (source: SongsSource) =>
          href(
            '/[artistSlug]/[year]/[month]/[day]',
            { artistSlug: inCollection.slug, year, month, day },
            collectionShowQuery({
              show: inCollection.showId,
              source: source.top ? undefined : source.id,
            })
          )
      : undefined;
  const trackHrefFor =
    collectionShowHref && ((_track: SongsTrack, source: SongsSource) => collectionShowHref(source));

  return (
    <TrackList
      {...props}
      trackHrefFor={trackHrefFor}
      showHrefFor={collectionShowHref}
      playing={playing}
      trackActions={canQueue ? trackActions : undefined}
      headerActions={canQueue ? headerActions : undefined}
      onPlayTrack={onPlayTrack}
    />
  );
}
