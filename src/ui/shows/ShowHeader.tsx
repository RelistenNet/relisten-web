import { Link } from '@timber-js/app/client';
import { href } from '@timber-js/app/routes';
import { MapPinIcon } from 'lucide-react';
import cn from '@/lib/cn';
import type { ShowDetail } from '@/domain/types';
import { recordingKind } from '@/lib/recordingNotes';
import { albumArtSearchParams } from '@/lib/searchParams/albumArtSearchParams';
import type { SongsSource } from '@/lib/showProjection';
import { durationToHHMMSS } from '@/lib/utils';
import PopularityBadge from '@/ui/base/PopularityBadge';
import RecordingBadge from '@/ui/shows/RecordingBadge';

/** As the tape cards' tags: a tint, not a border. */
const PLACE_TAG =
  'flex max-w-full min-w-0 items-center gap-2 self-start rounded-md bg-text-primary/5 px-2 py-1';

type ShowHeaderShow = Partial<Pick<ShowDetail, 'id' | 'venue' | 'popularity'>>;

/**
 * The top of a show's track list: the album art, the venue as its title (linking
 * to the venue's page) with its city under it, then the selected tape's type and
 * length, and how many people are listening. No state: TrackList, which picks
 * the tape, renders it.
 */
export default function ShowHeader({
  show,
  artistSlug,
  tape,
  linkVenue,
}: {
  show: ShowHeaderShow;
  artistSlug?: string;
  /** The selected tape. */
  tape: Pick<SongsSource, 'duration' | 'recordingType' | 'isSoundboard' | 'upstreamIdentifier'>;
  /** Off in embeds, which stay on the show. */
  linkVenue: boolean;
}) {
  const { venue } = show;
  const venueHref =
    linkVenue && artistSlug && venue?.slug
      ? href('/artists/[artistSlug]/venues/[venueSlug]', { artistSlug, venueSlug: venue.slug })
      : undefined;
  // The venue's name and city, one tag: a link to the venue's page where there is one.
  const place = venue?.name && (
    <>
      <MapPinIcon className="size-4 shrink-0 text-text-muted" aria-hidden />
      <span className="flex min-w-0 flex-col">
        <span className="truncate text-base font-medium text-text-primary">{venue.name}</span>
        {venue.location && (
          <span className="truncate text-sm text-text-muted">{venue.location}</span>
        )}
      </span>
    </>
  );

  return (
    <div className="flex items-center gap-4 border-b border-hairline p-3">
      {/* The art as a background over the box's color: an image that fails to load
          leaves the box, never a broken-image icon, and needs no script to notice. */}
      {show.id && (
        <div
          aria-hidden
          className="size-20 shrink-0 rounded-md bg-surface-recessed bg-cover bg-center"
          style={{
            backgroundImage: `url(${href(
              '/album-art/[showId].png',
              { showId: show.id },
              albumArtSearchParams.buildSearchParams({ size: '256' })
            )})`,
          }}
        />
      )}
      {/* Edged to the art: where it was at its top, this tape at its bottom. */}
      <div className="flex min-h-20 min-w-0 flex-1 flex-col justify-between gap-2 self-stretch">
        {place &&
          (venueHref ? (
            <Link
              href={venueHref}
              title={[venue.name, venue.location].filter(Boolean).join(', ')}
              className={cn(PLACE_TAG, 'transition-colors hover:bg-text-primary/10')}
            >
              {place}
            </Link>
          ) : (
            <div className={PLACE_TAG}>{place}</div>
          ))}
        <div className="flex items-center gap-2.5 text-xs text-text-muted tabular-nums">
          <RecordingBadge kind={recordingKind(tape.recordingType, tape)} />
          {!!tape.duration && (
            <span className="text-sm text-text-primary">{durationToHHMMSS(tape.duration)}</span>
          )}
          <PopularityBadge popularity={show.popularity} className="ml-auto" />
        </div>
      </div>
    </div>
  );
}
