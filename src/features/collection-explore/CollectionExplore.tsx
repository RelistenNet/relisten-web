import { Link } from '@timber-js/app/client';
import { href } from '@timber-js/app/routes';
import { getArtistDirectory } from '@/data/artists';
import {
  collectionArtists,
  collectionBySlug,
  collectionYears,
  collectionShows,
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
// when, then a table. Shows: every show (one cached request), narrowed by the
// chart, the year, soundboard and artist filters. Artists: its performers,
// busiest first, each opening its shows. The browse view is /{slug}
// (docs/collections.md).

const FILTER_IDS = ['year', 'sbd', 'artist'] as const;
const searchParams = tableSearchParams(FILTER_IDS);

/** The shows table, with an artist filter over `performerOf` (show id → slug). */
const showsSpec = (
  performerOf: ReadonlyMap<string, string>,
  nameOf: ReadonlyMap<string, string>
): TableSpec<ShowRow> => ({
  sorts: showSorts,
  defaultSort: { id: 'date', dir: 'desc' },
  searchText: showSearchText,
  filters: [
    showFilters.year,
    showFilters.sbd,
    // A chip when set (from the Artists table), never a menu of 1,945.
    {
      kind: 'select',
      id: 'artist',
      label: 'Artist',
      value: (r) => performerOf.get(r.showId) ?? null,
      optionLabel: (slug) => nameOf.get(slug) ?? slug,
    },
  ],
  pageSize: 25,
});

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
  // Every show, as a venue's page has all of its: the chart and the filters
  // narrow them (one cached request).
  const shows = view === 'shows' ? await collectionShows.get(collection.id) : [];
  const rows = collectionShowRows(
    shows,
    collection.slug,
    directory.byId,
    new Map(performers.map((p) => [p.artistId, p.name]))
  );
  const slugOf = new Map(
    performers.flatMap((p): [string, string][] => (p.slug ? [[p.artistId, p.slug]] : []))
  );
  const spec = showsSpec(
    new Map(
      shows.flatMap((sh): [string, string][] => {
        const slug = slugOf.get(sh.artistId);
        return slug ? [[sh.id, slug]] : [];
      })
    ),
    new Map(
      performers.flatMap((p): [string, string][] => (p.slug ? [[p.slug, p.name ?? p.slug]] : []))
    )
  );

  const pathname = href('/collections/[collectionSlug]', { collectionSlug });
  const result = queryTable(rows, spec, toTableState(params, FILTER_IDS));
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
      </PageHeader>

      {/* Which view: above the chart and table it switches. */}
      <ViewSwitch collectionSlug={collectionSlug} view={view} />

      {view === 'shows' && (
        <YearChart
          counts={new Map(years.map((y) => [y.year, y.showCount]))}
          noun="show"
          selectedYear={(params as TableParams).year as string | undefined}
          hrefFor={(y) => tableHref(pathname, params, { year: y })}
        />
      )}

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
          params={params}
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
          searchPlaceholder="Search artists, dates"
          chipFilters={['year', 'artist']}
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

type PerformerRow = { artistId: string; name: string; showCount: number; showsHref?: string };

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
  // Each opens the collection's shows, filtered to that performer (search-only
  // ones too: the filter needs no artist page).
  const shows = href('/collections/[collectionSlug]', { collectionSlug });
  const rows: PerformerRow[] = performers.map((p) => ({
    artistId: p.artistId,
    name: directory.get(p.artistId)?.name ?? p.name ?? 'Unknown artist',
    showCount: p.showCount,
    showsHref: p.slug ? tableHref(shows, {}, { artist: p.slug }) : undefined,
  }));
  const result = queryTable(rows, artistSpec, toTableState(params, ARTIST_FILTERS));
  const max = Math.max(0, ...rows.map((r) => r.showCount));
  const columns: Column<PerformerRow>[] = [
    {
      id: 'artist',
      label: 'Artist',
      sorts: [{ id: 'name', label: 'Artist' }],
      cell: (r) =>
        r.showsHref ? (
          <Link href={r.showsHref} className="truncate font-medium hover:underline">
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
