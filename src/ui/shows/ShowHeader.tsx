import { Link } from '@timber-js/app/client';
import { href } from '@timber-js/app/routes';
import { MapPinIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import cn from '@/lib/cn';
import { recordingKind } from '@/lib/recordingNotes';
import { albumArtSearchParams } from '@/lib/searchParams/albumArtSearchParams';
import type { SongsShow, SongsSource } from '@/lib/showProjection';
import { durationToHHMMSS } from '@/lib/utils';
import PopularityBadge from '@/ui/base/PopularityBadge';
import RecordingBadge from '@/ui/shows/RecordingBadge';
import { formatShowDateLong } from '@/ui/shows/stats';

// The top of a show's track list, in the order a listener asks: which show
// (its date, where, the tour), what they'll hear (this tape, and that there
// are others), and what they can do (play it, queue it, share it). No state:
// TrackList, which picks the tape, renders it.

/** As the tape cards' tags: a tint, not a border. */
const PLACE_TAG =
  'flex max-w-full min-w-0 items-center gap-2 self-start rounded-md bg-text-primary/5 px-2 py-1';

/** Upstream fills empty credits with "unknown" and the like. */
const credited = (...names: (string | undefined)[]) =>
  names.find((name) => name?.trim() && !/^unknown\b/i.test(name.trim()));

export default function ShowHeader({
  show,
  artistSlug,
  tape,
  tapeNumber,
  tapeCount,
  linkVenue,
  actions,
}: {
  show: Partial<Pick<SongsShow, 'id' | 'date' | 'venue' | 'popularity' | 'tourName'>>;
  artistSlug?: string;
  /** The selected tape. */
  tape: Pick<
    SongsSource,
    | 'duration'
    | 'recordingType'
    | 'isSoundboard'
    | 'upstreamIdentifier'
    | 'avgRating'
    | 'taper'
    | 'transferrer'
  >;
  /** Its place among the show's tapes, in display order. */
  tapeNumber: number;
  tapeCount: number;
  /** Off in embeds, which stay on the show. */
  linkVenue: boolean;
  /** Play, queue, add and share the tape (the player's; none in embeds). */
  actions?: ReactNode;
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
        <span className="truncate text-sm font-medium text-text-primary">{venue.name}</span>
        {venue.location && (
          <span className="truncate text-xs text-text-muted">{venue.location}</span>
        )}
      </span>
    </>
  );
  const credit = credited(tape.taper, tape.transferrer);

  return (
    <div className="flex flex-col gap-3 border-b border-hairline p-3">
      {/* Which show. */}
      <div className="flex gap-4">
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
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          {show.date && (
            <h2 className="mb-0 text-base leading-tight font-semibold text-text-primary">
              {formatShowDateLong(show.date)}
            </h2>
          )}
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
          {show.tourName && <div className="truncate text-xs text-text-muted">{show.tourName}</div>}
        </div>
      </div>

      {/* What they'll hear: this tape, and that there are others. */}
      <div className="flex items-center gap-2 text-xs text-text-muted tabular-nums">
        <RecordingBadge kind={recordingKind(tape.recordingType, tape)} />
        {credit && <span className="min-w-0 truncate">{credit}</span>}
        {tape.avgRating > 0 && <span className="shrink-0">★ {tape.avgRating.toFixed(2)}</span>}
        {!!tape.duration && (
          <span className="shrink-0 text-sm text-text-primary">
            {durationToHHMMSS(tape.duration)}
          </span>
        )}
        {tapeCount > 1 && (
          // Beside the track list on wide screens; further down the page on phones.
          <a href="#sources" className="ml-auto shrink-0 hover:text-text-primary">
            Tape {tapeNumber} of {tapeCount} ›
          </a>
        )}
      </div>

      {/* What they can do. */}
      <div className="flex min-w-0 items-center gap-1">
        {actions}
        <PopularityBadge popularity={show.popularity} className="ml-auto" />
      </div>
    </div>
  );
}
