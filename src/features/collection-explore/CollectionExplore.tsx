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

export default async function CollectionExplore({ collectionSlug }: { collectionSlug: string }) {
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
  const shows = year ? await collectionYearShows.get(collection.id, Number(year), '') : [];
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
        <YearChart
          counts={new Map(years.map((y) => [y.year, y.showCount]))}
          noun="show"
          selectedYear={year}
          hrefFor={(y) => tableHref(pathname, params, { year: y })}
        />
      </PageHeader>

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
    </div>
  );
}

export async function collectionMetadata(collectionSlug: string) {
  const collection = await collectionBySlug.get(collectionSlug).catch(() => undefined);
  return collection
    ? { title: `${collection.name} Collection`, description: collection.description }
    : {};
}
