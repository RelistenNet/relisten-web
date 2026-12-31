import { href } from '@timber-js/app/routes';
import { Link } from '@timber-js/app/client';
import type { ShowRow } from './rows';
import type { TableFilter, TableSpec } from '@/ui/table/query';
import { durationToHHMMSS, numberFormat } from '@/lib/utils';
import Tooltip from '@/ui/base/Tooltip';
import Tag from '@/ui/base/Tag';
import { formatShowDate } from './stats';
import type { Column } from '@/ui/table/types';

// Columns, sorts, and filters shared by every table of shows (venue pages, song
// pages). Each page picks the columns it needs.

/** A show cell's second line ("Venue · Location", "Artist · Venue"): muted, its own color set as links default to the text color. */
const SECOND_LINE_LINK = 'text-text-muted hover:text-text-primary hover:underline';

export const showColumns = {
  /** Date, venue, and location in one cell, sortable by date or venue. */
  show: {
    id: 'show',
    label: 'Show',
    sorts: [
      { id: 'date', label: 'Date', firstDir: 'desc' },
      { id: 'venue', label: 'Venue' },
    ],
    cell: (r) => (
      <div className="flex min-w-0 flex-col">
        <span className="flex min-w-0 items-center gap-1">
          <Link href={r.href} className="font-medium hover:underline">
            {r.date}
          </Link>
          {r.sbd && <Tag>SBD</Tag>}
        </span>
        {/* Venue and location as one muted line, all of it the venue's link. */}
        <span
          className="truncate text-text-muted"
          title={[r.venueName, r.location].filter(Boolean).join(' · ')}
        >
          {r.venueName && r.venueSlug ? (
            <Link
              href={href('/artists/[artistSlug]/venues/[venueSlug]', {
                artistSlug: r.artistSlug,
                venueSlug: r.venueSlug,
              })}
              className={SECOND_LINE_LINK}
            >
              {[r.venueName, r.location].filter(Boolean).join(' · ')}
            </Link>
          ) : (
            [r.venueName ?? '—', r.location].filter(Boolean).join(' · ')
          )}
        </span>
      </div>
    ),
  },
  /** Song and show pages: a track's length. */
  length: {
    id: 'length',
    // "40:42" (or "~1:02:13") needs less on a phone, where the show column needs the room.
    width: 'w-20 sm:w-24',
    label: 'Length',
    sortable: true,
    firstDir: 'desc',
    align: 'right',
    // "~": measured from files that also hold other songs (a segue), so it runs long.
    // The tooltip names the whole file, so it's clear what the "~" length covers.
    cell: (r) => {
      if (!r.songDuration) return '—';
      const length = durationToHHMMSS(Math.round(r.songDuration));
      if (!r.songDurationApprox) return length;
      return (
        <Tooltip
          content={r.trackTitle ?? 'Measured from a file that includes other songs'}
          align="left"
        >
          <span tabIndex={0} className="cursor-help underline decoration-dotted underline-offset-4">
            ~{length}
          </span>
        </Tooltip>
      );
    },
  },
  /**
   * A venue's shows: the date, then "Artist · Venue" as one link to that
   * artist's page for the venue, as the show column has the date, then the
   * venue. Sortable by date or artist.
   */
  dateArtist: {
    id: 'dateArtist',
    label: 'Show',
    sorts: [
      { id: 'date', label: 'Date', firstDir: 'desc' },
      { id: 'artist', label: 'Artist' },
    ],
    cell: (r) => (
      <div className="flex min-w-0 flex-col">
        <span className="flex min-w-0 items-center gap-1">
          <Link href={r.href} className="font-medium hover:underline">
            {r.date}
          </Link>
          {r.sbd && <Tag>SBD</Tag>}
        </span>
        <span
          className="truncate text-text-muted"
          title={[r.artistName, r.venueName].filter(Boolean).join(' · ')}
        >
          {r.artistSlug ? (
            <Link
              href={
                r.venueSlug
                  ? href('/artists/[artistSlug]/venues/[venueSlug]', {
                      artistSlug: r.artistSlug,
                      venueSlug: r.venueSlug,
                    })
                  : href('/artists/[artistSlug]', { artistSlug: r.artistSlug })
              }
              className={SECOND_LINE_LINK}
            >
              {[r.artistName, r.venueName].filter(Boolean).join(' · ')}
            </Link>
          ) : (
            [r.artistName, r.venueName].filter(Boolean).join(' · ')
          )}
        </span>
      </div>
    ),
  },
  added: {
    id: 'added',
    width: 'w-32',
    label: 'Added',
    sortable: true,
    firstDir: 'desc',
    cell: (r) => formatShowDate(r.addedAt.slice(0, 10)),
  },
  tapes: {
    id: 'tapes',
    width: 'w-20',
    label: 'Tapes',
    sortable: true,
    firstDir: 'desc',
    align: 'right',
    cell: (r) => r.tapes,
  },
  rating: {
    id: 'rating',
    width: 'w-20',
    label: 'Rating',
    sortable: true,
    firstDir: 'desc',
    align: 'right',
    hideBelow: 'sm',
    cell: (r) => (r.rating === null ? '—' : r.rating.toFixed(1)),
  },
  plays: {
    id: 'plays',
    width: 'w-28',
    label: 'Plays (30d)',
    sortable: true,
    firstDir: 'desc',
    align: 'right',
    hideBelow: 'sm',
    cell: (r) => numberFormat.format(r.plays30d),
  },
} satisfies Record<string, Column<ShowRow>>;

export const showSorts: TableSpec<ShowRow>['sorts'] = {
  date: (r) => r.date,
  artist: (r) => r.artistName,
  venue: (r) => r.venueName,
  length: (r) => r.songDuration,
  added: (r) => r.addedAt,
  tapes: (r) => r.tapes,
  rating: (r) => r.rating,
  plays: (r) => r.plays30d,
};

export const showSearchText = (r: ShowRow) =>
  [r.date, r.artistName, r.venueName, r.location].filter(Boolean).join(' ');

export const showFilters = {
  year: {
    kind: 'select',
    id: 'year',
    label: 'Year',
    value: (r) => r.year,
    optionOrder: 'value-desc',
  },
  sbd: { kind: 'toggle', id: 'sbd', label: 'Soundboard only', test: (r) => r.sbd },
} satisfies Record<string, TableFilter<ShowRow>>;
