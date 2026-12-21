import { Link } from '@timber-js/app/client';
import { href } from '@timber-js/app/routes';
import { getArtistDirectory } from '@/data/artists';
import {
  collectionArtists,
  collectionBySlug,
  collectionYears,
  collectionYearShows,
} from '@/data/collections';
import { numberFormat } from '@/lib/utils';
import cn from '@/lib/cn';
import type { Artist, CollectionArtist } from '@/domain/types';
import type { Column } from '@/ui/table/types';
import { playShowColumn, queueShowColumn } from '@/player/showColumns';
import PageHeader, { type StatItem } from '@/ui/base/PageHeader';
import { ALL_ARTISTS_CRUMB } from '@/ui/base/crumbs';
import YearChart from '@/ui/base/YearChart';
import { showColumns, showFilters, showSearchText, showSorts } from '@/ui/shows/columns';
import { collectionShowRows, type ShowRow } from '@/ui/shows/rows';
import DataTable from '@/ui/table/DataTable';
import { tableHref, tableSearchParams, toTableState, type TableParams } from '@/ui/table/params';
import { queryTable, type TableSpec } from '@/ui/table/query';

// A collection's page (/collections/{slug}), as a venue's: who's in it and
// when, then its shows. The API serves a collection's shows a year at a time
// (Aadam Jacobs has 3,828 over 39 years), so the chart comes from the year
// counts, and the table lists the year picked there: the latest by default.
// The browse view is /{slug} (docs/collections.md).

const FILTER_IDS = ['year', 'sbd'] as const;
const searchParams = tableSearchParams(FILTER_IDS);

const spec: TableSpec<ShowRow> = {
  sorts: showSorts,
  defaultSort: { id: 'date', dir: 'desc' },
  searchText: showSearchText,
  filters: [showFilters.year, showFilters.sbd],
  pageSize: 25,
};

export type CollectionView = 'shows' | 'artists';

export default async function CollectionExplore({
  collectionSlug,
  view,
}: {
  collectionSlug: string;
  view: CollectionView;
}) {
  const collection = await collectionBySlug.orDeny(collectionSlug);
  const [years, performers, directory, params] = await Promise.all([
    collectionYears.get(collection.id),
    collectionArtists.get(collection.id),
    getArtistDirectory(),
    searchParams.get(),
  ]);
  const wanted = (params as TableParams).year as string | undefined;
  const latest = years.reduce((a, b) => (b.year > a ? b.year : a), years[0]?.year ?? '');
  // A year it has shows in, else the latest.
  const year = years.find((y) => y.year === wanted)?.year ?? latest;
  const shows =
    view === 'shows' && year ? await collectionYearShows.get(collection.id, Number(year), '') : [];
  const rows = collectionShowRows(
    shows,
    collection.slug,
    directory.byId,
    new Map(performers.map((p) => [p.artistId, p.name]))
  );

  const pathname = href('/collections/[collectionSlug]', { collectionSlug });
  const result = queryTable(rows, spec, toTableState({ ...params, year }, FILTER_IDS));
  const busiest = performers.reduce<(typeof performers)[number] | undefined>(
    (best, p) => (!best || p.showCount > best.showCount ? p : best),
    undefined
  );
  const span = years.map((y) => y.year).sort();

  const stats: StatItem[] = [
    { label: 'Shows', value: numberFormat.format(collection.showCount) },
    {
      label: 'Artists',
      value: numberFormat.format(collection.artistCount),
      detail: busiest?.name && `most: ${busiest.name} (${busiest.showCount})`,
    },
    {
      label: 'Years',
      value: numberFormat.format(years.length),
      detail: span.length > 1 ? `${span[0]}–${span.at(-1)}` : undefined,
    },
  ];

  return (
    <div className="detail-page flex flex-col gap-6">
      <PageHeader
        crumbs={[ALL_ARTISTS_CRUMB]}
        title={`${collection.name} Collection`}
        meta={collection.links.map((link) => (
          <a
            key={link.url}
            href={link.url}
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-accent"
          >
            {link.label ?? link.url} ↗
          </a>
        ))}
        stats={stats}
        actions={
          <Link
            href={href('/[artistSlug]', { artistSlug: collection.slug })}
            className="
              inline-flex items-center gap-1.5 rounded-lg border border-hairline px-3 py-1.5
              text-sm text-text-primary hover:bg-surface-hover
            "
          >
            Browse by Year ›
          </Link>
        }
      >
        {collection.description && (
          <p className="mb-0 max-w-prose text-text-secondary">{collection.description}</p>
        )}
        {view === 'shows' && (
          <YearChart
            counts={new Map(years.map((y) => [y.year, y.showCount]))}
            noun="show"
            selectedYear={year}
            hrefFor={(y) => tableHref(pathname, params, { year: y })}
          />
        )}
      </PageHeader>

      {/* Which table: right above it, as tabs over what they switch. */}
      <ViewSwitch collectionSlug={collectionSlug} view={view} />

      {view === 'artists' && (
        <CollectionArtistsTable
          collectionSlug={collectionSlug}
          performers={performers}
          directory={directory.byId}
        />
      )}

      {view === 'shows' && (
        <DataTable
          pathname={pathname}
          params={{ ...params, year }}
          spec={spec}
          result={result}
          columns={[
            playShowColumn,
            showColumns.dateArtist,
            showColumns.tapes,
            showColumns.rating,
            showColumns.plays,
            queueShowColumn,
          ]}
          rowKey={(r) => r.id}
          rowHref={(r) => r.href}
          noun="show"
          searchPlaceholder={`Search ${year} by artist or date`}
        />
      )}
    </div>
  );
}

/** Shows and Artists: the page's two tables, each its own URL (their params are their own). */
function ViewSwitch({ collectionSlug, view }: { collectionSlug: string; view: CollectionView }) {
  const views = [
    {
      id: 'shows',
      label: 'Shows',
      href: href('/collections/[collectionSlug]', { collectionSlug }),
    },
    {
      id: 'artists',
      label: 'Artists',
      href: href('/collections/[collectionSlug]/artists', { collectionSlug }),
    },
  ] as const;
  return (
    <nav
      aria-label="View"
      className="grid w-fit auto-cols-fr grid-flow-col rounded-md border border-hairline bg-surface-recessed p-0.5"
    >
      {views.map((v) => (
        <Link
          key={v.id}
          href={v.href}
          aria-current={v.id === view ? 'page' : undefined}
          className={cn(
            'rounded-sm px-3 py-1 text-center text-sm transition-colors',
            v.id === view
              ? 'bg-surface-raised text-text-primary shadow-sm'
              : 'text-text-secondary hover:text-text-primary'
          )}
        >
          {v.label}
        </Link>
      ))}
    </nav>
  );
}

type PerformerRow = { artistId: string; name: string; showCount: number; slug?: string };

const ARTIST_FILTERS = [] as const;
const artistSearchParams = tableSearchParams(ARTIST_FILTERS);

const artistSpec: TableSpec<PerformerRow> = {
  sorts: { name: (r) => r.name, shows: (r) => r.showCount },
  defaultSort: { id: 'shows', dir: 'desc' },
  searchText: (r) => r.name,
  filters: [],
  pageSize: 25,
};

/** A collection's performers, busiest first (one cached request; the table sends a page). */
async function CollectionArtistsTable({
  collectionSlug,
  performers,
  directory,
}: {
  collectionSlug: string;
  performers: CollectionArtist[];
  directory: ReadonlyMap<string, Artist>;
}) {
  const params = await artistSearchParams.get();
  const rows: PerformerRow[] = performers.map((p) => {
    const artist = directory.get(p.artistId);
    return {
      artistId: p.artistId,
      name: artist?.name ?? p.name ?? 'Unknown artist',
      showCount: p.showCount,
      slug: artist?.slug,
    };
  });
  const result = queryTable(rows, artistSpec, toTableState(params, ARTIST_FILTERS));
  const max = Math.max(0, ...rows.map((r) => r.showCount));
  const columns: Column<PerformerRow>[] = [
    {
      id: 'artist',
      label: 'Artist',
      sorts: [{ id: 'name', label: 'Artist' }],
      cell: (r) =>
        // Search-only performers have no page yet (RE-117).
        r.slug ? (
          <Link
            href={href('/[artistSlug]', { artistSlug: r.slug })}
            className="truncate font-medium hover:underline"
          >
            {r.name}
          </Link>
        ) : (
          <span className="truncate font-medium">{r.name}</span>
        ),
    },
    {
      id: 'shows',
      label: 'Shows',
      sortable: true,
      firstDir: 'desc',
      align: 'right',
      width: 'w-20 sm:w-56',
      bar: { value: (r) => r.showCount, max },
      cell: (r) => numberFormat.format(r.showCount),
    },
  ];
  return (
    <DataTable
      pathname={href('/collections/[collectionSlug]/artists', { collectionSlug })}
      params={params}
      spec={artistSpec}
      result={result}
      columns={columns}
      rowKey={(r) => r.artistId}
      minWidth="min-w-0"
      noun="artist"
      searchPlaceholder="Search artists"
    />
  );
}

export async function collectionMetadata(collectionSlug: string, view: CollectionView) {
  const collection = await collectionBySlug.get(collectionSlug).catch(() => undefined);
  if (!collection) return {};
  const title = `${collection.name} Collection`;
  return {
    title: view === 'artists' ? `Artists | ${title}` : title,
    description: collection.description,
  };
}
