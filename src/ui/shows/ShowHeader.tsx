import { Link } from '@timber-js/app/client';
import { href } from '@timber-js/app/routes';
import { Fragment, type ReactNode } from 'react';
import { recordingKind } from '@/lib/recordingNotes';
import cn from '@/lib/cn';
import { albumArtSearchParams } from '@/lib/searchParams/albumArtSearchParams';
import type { SongsShow, SongsSource } from '@/lib/showProjection';
import { durationToHHMMSS } from '@/lib/utils';
import PopularityBadge from '@/ui/base/PopularityBadge';
import RecordingBadge from '@/ui/shows/RecordingBadge';
import { formatShowDateWithDay } from '@/ui/shows/stats';

// The top of a show's track list, in the order a listener asks: which show
// (its date, where, the tour), what they'll hear (this tape, and that there
// are others), and what they can do (play it, queue it, share it). No state:
// TrackList, which picks the tape, renders it.

const TAPES_LINK = 'ml-auto shrink-0 hover:text-text-primary';

/** Upstream fills empty credits with "unknown" and the like. */
const credited = (...names: (string | undefined)[]) =>
  names.find((name) => name?.trim() && !/^unknown\b/i.test(name.trim()));

/** Its parts, a dot apart. */
const Dotted = ({ parts }: { parts: ReactNode[] }) =>
  parts.filter(Boolean).map((part, i) => (
    <Fragment key={i}>
      {i > 0 && <span aria-hidden> · </span>}
      {part}
    </Fragment>
  ));

export default function ShowHeader({
  show,
  artistSlug,
  tape,
  tapeNumber,
  tapeCount,
  linkVenue,
  actions,
  sourcesHref,
  venueForAllArtists = false,
  tapes,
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
  /** The show's page at its tapes (`#sources`), for narrow screens; none in embeds. */
  sourcesHref?: string;
  /** The venue's page for every artist (a collection's show: its performer may have no page). */
  venueForAllArtists?: boolean;
  /** The show's tapes, to pick from below lg where there's no page listing them (a collection's). */
  tapes?: { href: string; label: string; current: boolean }[];
}) {
  const { venue } = show;
  const venueHref =
    linkVenue && venue?.slug
      ? venueForAllArtists
        ? href('/venues/[venueSlug]', { venueSlug: venue.slug })
        : artistSlug
          ? href('/artists/[artistSlug]/venues/[venueSlug]', { artistSlug, venueSlug: venue.slug })
          : undefined
      : undefined;

  return (
    // Three tiers, one emphasis each: the show (its date), what plays (its type),
    // what to do (Play).
    <div className="flex flex-col gap-3 border-b border-hairline p-3">
      <div className="flex items-center gap-3">
        {/* The art as a background over the box's color: an image that fails to load
            leaves the box, never a broken-image icon, and needs no script to notice. */}
        {show.id && (
          <div
            aria-hidden
            className="size-14 shrink-0 rounded-md bg-surface-recessed bg-cover bg-center"
            style={{
              backgroundImage: `url(${href(
                '/album-art/[showId].png',
                { showId: show.id },
                albumArtSearchParams.buildSearchParams({ size: '256' })
              )})`,
            }}
          />
        )}
        <div className="flex min-w-0 flex-1 flex-col">
          {show.date && (
            <h2 className="mb-0.5 text-base leading-tight font-semibold text-text-primary">
              {formatShowDateWithDay(show.date)}
            </h2>
          )}
          {venue?.name &&
            (venueHref ? (
              <Link
                href={venueHref}
                className="truncate text-sm text-text-primary hover:underline"
                title={[venue.name, venue.location].filter(Boolean).join(', ')}
              >
                {venue.name} ›
              </Link>
            ) : (
              <span className="truncate text-sm text-text-primary">{venue.name}</span>
            ))}
          <span className="truncate text-xs text-text-muted">
            <Dotted parts={[venue?.location, show.tourName]} />
          </span>
        </div>
      </div>

      <div className="flex items-center gap-2 text-xs text-text-muted tabular-nums">
        <RecordingBadge kind={recordingKind(tape.recordingType, tape)} />
        <span className="min-w-0 truncate">
          <Dotted
            parts={[
              credited(tape.taper, tape.transferrer),
              tape.avgRating > 0 && `★ ${tape.avgRating.toFixed(2)}`,
              !!tape.duration && durationToHHMMSS(tape.duration),
            ]}
          />
        </span>
        {tapeCount > 1 && (
          <>
            {/* Wide, the Sources column is beside the track list. */}
            <a href="#sources" className={cn(TAPES_LINK, 'max-lg:hidden')}>
              Tape {tapeNumber} of {tapeCount} ›
            </a>
            {/* Narrower, the browse view shows one column at a time (globals.css,
                .browse-col), so the tapes are on the show's page, under its tracks. */}
            {sourcesHref ? (
              <Link href={sourcesHref} className={cn(TAPES_LINK, 'lg:hidden')}>
                Tape {tapeNumber} of {tapeCount} ›
              </Link>
            ) : tapes ? (
              // No such page for a collection's show: its tapes, in place. Keyed on the
              // tape, so picking one (a client navigation) closes it.
              <details key={tapeNumber} className="relative ml-auto shrink-0 lg:hidden">
                <summary className="cursor-pointer list-none hover:text-text-primary [&::-webkit-details-marker]:hidden">
                  Tape {tapeNumber} of {tapeCount} ▾
                </summary>
                <ul
                  role="list"
                  className="
                    absolute right-0 z-20 m-0 mt-1 w-64 list-none rounded-md border border-hairline
                    bg-surface-raised p-1 shadow-lg
                  "
                >
                  {tapes.map((tape) => (
                    <li key={tape.href} className="m-0">
                      <Link
                        href={tape.href}
                        aria-current={tape.current ? 'true' : undefined}
                        className={cn(
                          'block truncate rounded-sm p-2 text-text-secondary hover:bg-surface-hover',
                          tape.current && 'bg-accent/10 text-text-primary'
                        )}
                      >
                        {tape.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </details>
            ) : (
              <span className="ml-auto shrink-0 lg:hidden">
                Tape {tapeNumber} of {tapeCount}
              </span>
            )}
          </>
        )}
      </div>

      <div className="flex min-w-0 items-center gap-1">
        {actions}
        <PopularityBadge popularity={show.popularity} className="ml-auto" />
      </div>
    </div>
  );
}
