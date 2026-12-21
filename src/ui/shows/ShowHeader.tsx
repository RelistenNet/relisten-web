import { Link } from '@timber-js/app/client';
import { href } from '@timber-js/app/routes';
import { MapPinIcon } from 'lucide-react';
import type { ShowDetail } from '@/domain/types';
import { recordingKind } from '@/lib/recordingNotes';
import { albumArtSearchParams } from '@/lib/searchParams/albumArtSearchParams';
import type { SongsSource } from '@/lib/showProjection';
import { durationToHHMMSS } from '@/lib/utils';
import PopularityBadge from '@/ui/base/PopularityBadge';
import RecordingBadge from '@/ui/shows/RecordingBadge';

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
  const venueName = venue?.name && (
    <>
      <MapPinIcon className="size-4 shrink-0 text-text-muted" aria-hidden />
      <span className="truncate">{venue.name}</span>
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
      {/* Two groups, edged to the art: where it was at its top, this tape at its bottom. */}
      <div className="flex min-h-20 min-w-0 flex-1 flex-col justify-between gap-2 self-stretch">
        <div className="flex min-w-0 flex-col gap-0.5">
          {venueName &&
            (venueHref ? (
              <Link
                href={venueHref}
                title={venue.name}
                className="flex min-w-0 items-center gap-1 self-start text-base font-medium text-text-primary hover:underline"
              >
                {venueName}
              </Link>
            ) : (
              <span
                title={venue.name}
                className="flex min-w-0 items-center gap-1 text-base font-medium text-text-primary"
              >
                {venueName}
              </span>
            ))}
          {venue?.location && (
            // Under the venue's name, past its pin.
            <div className="truncate pl-5 text-sm text-text-muted">{venue.location}</div>
          )}
        </div>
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
