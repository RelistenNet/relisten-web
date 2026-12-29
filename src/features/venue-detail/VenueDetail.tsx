import { href } from '@timber-js/app/routes';
import { favoriteTargetFor } from '@/domain/favorites';
import FavoriteButton from '@/favorites/FavoriteButton';
import { loadScopedVenue } from './load';
import DataTable from '@/ui/table/DataTable';
import { showColumns, showFilters, showSearchText, showSorts } from '@/ui/shows/columns';
import { playShowColumn, queueShowColumn } from '@/player/showColumns';
import ArtistCover from '@/ui/base/ArtistCover';
import PageHeader, { type StatItem } from '@/ui/base/PageHeader';
import { artistListCrumbs } from '@/ui/base/crumbs';
import YearChart from '@/ui/base/YearChart';
import { tableHref, tableSearchParams, toTableState, type TableParams } from '@/ui/table/params';
import { queryTable, type TableSpec } from '@/ui/table/query';
import type { ShowRow } from '@/ui/shows/rows';
import { formatShowDate, showStats, timeAgo } from '@/ui/shows/stats';
import { numberFormat } from '@/lib/utils';
import { Link } from '@timber-js/app/client';
import { findArtistBySlug } from '@/data/artists';
import ArtistScopeSelect from './ArtistScopeSelect';

// A venue's shows: across every artist (/venues/msg), or one artist's
// (/artists/phish/venues/msg). Both come from the same cached venue fetch; the artist
// scope just narrows the rows, so stats, chart, and table all follow it.

const FILTER_IDS = ['year', 'sbd'] as const;
const searchParams = tableSearchParams(FILTER_IDS);

const venueSpec: TableSpec<ShowRow> = {
  sorts: showSorts,
  defaultSort: { id: 'date', dir: 'desc' },
  searchText: showSearchText,
  filters: [showFilters.year, showFilters.sbd],
  pageSize: 25,
};

export default async function VenueDetail({
  venueSlug,
  artistSlug,
}: {
  venueSlug: string;
  artistSlug?: string;
}) {
  const [{ venue, rows }, params, artist] = await Promise.all([
    loadScopedVenue(venueSlug, artistSlug),
    searchParams.get(),
    findArtistBySlug(artistSlug),
  ]);

  const pathname = artistSlug
    ? href('/artists/[artistSlug]/venues/[venueSlug]', { artistSlug, venueSlug })
    : href('/venues/[venueSlug]', { venueSlug });
  const venueTarget = favoriteTargetFor(venue.id);
  const result = queryTable(rows, venueSpec, toTableState(params, FILTER_IDS));
  const stats = showStats(rows);

  // Artists who played here, busiest first: the scope picker and "Artists" stat.
  const perArtist = new Map<string, { slug: string; name: string; count: number }>();
  for (const r of venue.rows) {
    const a = perArtist.get(r.artistSlug) ?? { slug: r.artistSlug, name: r.artistName, count: 0 };
    a.count++;
    perArtist.set(r.artistSlug, a);
  }
  const artists = [...perArtist.values()].sort((a, b) => b.count - a.count);

  const statItems: StatItem[] = [{ label: 'Shows', value: numberFormat.format(rows.length) }];
  if (!artistSlug) {
    statItems.push({
      label: 'Artists',
      value: numberFormat.format(artists.length),
      detail: artists.length > 1 ? `most: ${artists[0].name} (${artists[0].count})` : undefined,
    });
  }
  if (stats.first && stats.last) {
    statItems.push(
      {
        label: 'First show',
        value: <DateLink row={stats.first} />,
        detail: !artistSlug && artists.length > 1 ? stats.first.artistName : undefined,
      },
      {
        label: 'Last show',
        value: <DateLink row={stats.last} />,
        detail: timeAgo(stats.last.date),
      }
    );
  }

  return (
    <div className="detail-page flex flex-col gap-6">
      <PageHeader
        crumbs={
          artist
            ? artistListCrumbs(artist, 'venues')
            : [{ label: 'All Venues', href: href('/venues') }]
        }
        cover={artist && <ArtistCover artist={artist} />}
        title={venue.name}
        meta={[
          venue.location,
          // venue.otherNames.length > 0 && `Also known as ${venue.otherNames.join(', ')}`,
        ]}
        aside={
          artists.length > 1 && (
            <ArtistScopeSelect venueSlug={venueSlug} artistSlug={artistSlug} artists={artists} />
          )
        }
        stats={statItems}
        actions={
          venueTarget && <FavoriteButton target={venueTarget} name={venue.name} variant="action" />
        }
      >
        <YearChart
          counts={stats.byYear}
          noun="show"
          selectedYear={(params as TableParams).year as string | undefined}
          hrefFor={(year) => tableHref(pathname, params, { year })}
        />
      </PageHeader>

      <DataTable
        pathname={pathname}
        params={params}
        spec={venueSpec}
        result={result}
        columns={[
          playShowColumn,
          // One column without a width takes the rest of the row (the artist's, or
          // else the date's); with every width fixed the slack spreads to all of them.
          // The date, then "Artist · Venue"; one artist's rows sort by date only.
          artistSlug
            ? { ...showColumns.dateArtist, sorts: showColumns.dateArtist.sorts?.slice(0, 1) }
            : showColumns.dateArtist,
          showColumns.tapes,
          showColumns.rating,
          showColumns.plays,
          queueShowColumn,
        ]}
        rowKey={(r) => r.id}
        rowHref={(r) => r.href}
        noun="show"
        searchPlaceholder={artistSlug ? 'Search dates' : 'Search artists, dates'}
        chipFilters={['year']}
      />
    </div>
  );
}

function DateLink({ row }: { row: ShowRow }) {
  return (
    <Link href={row.href} className="hover:text-accent">
      {formatShowDate(row.date)}
    </Link>
  );
}

export async function venueMetadata(venueSlug: string, artistSlug?: string) {
  const loaded = await loadScopedVenue(venueSlug, artistSlug).catch(() => null);
  if (!loaded) return {};
  const { venue, artistName } = loaded;
  const place = [venue.name, venue.location].filter(Boolean).join(', ');
  return { title: artistSlug ? `${artistName} at ${place}` : place };
}
