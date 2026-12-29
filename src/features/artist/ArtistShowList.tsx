import { showFilterIds, showListParams } from '@/lib/searchParams/artistTableParams';
import FavoriteButton from '@/favorites/FavoriteButton';
import DataTable from '@/ui/table/DataTable';
import { showFilters, showSearchText, showSorts } from '@/ui/shows/columns';
import type { Column } from '@/ui/table/types';
import { tableHref, toTableState, type TableParams } from '@/ui/table/params';
import { showStats } from '@/ui/shows/stats';
import YearChart from '@/ui/base/YearChart';
import { queryTable, type SortDir, type TableSpec } from '@/ui/table/query';
import type { ShowRow } from '@/ui/shows/rows';
import ArtistCover from '@/ui/base/ArtistCover';
import PageHeader, { type StatItem } from '@/ui/base/PageHeader';
import type { Crumb } from '@/ui/base/crumbs';
import type { Artist } from '@/domain/types';
import type { ReactNode } from 'react';

// An artist's list of shows as a table page: all of them, recently added, on a
// date. Each page passes its rows, columns, and default order.

type Props = {
  artist: Artist;
  /** The pages this list sits under; none on the artist's own page. */
  crumbs?: Crumb[];
  title: string;
  /** Muted lines under the title. */
  meta?: ReactNode[];
  stats?: StatItem[];
  /** Controls beside the title (a date picker). */
  aside?: ReactNode;
  rows: ShowRow[];
  columns: Column<ShowRow>[];
  defaultSort: { id: string; dir: SortDir };
  pathname: string;
  /** Page params the table's links must keep (today-in-history's ?month=&day=). */
  extraParams?: TableParams;
};

export default async function ArtistShowList({
  artist,
  crumbs,
  title,
  meta,
  stats,
  aside,
  rows,
  columns,
  defaultSort,
  pathname,
  extraParams,
}: Props) {
  const params: TableParams = { ...(await showListParams.get()), ...extraParams };
  const spec: TableSpec<ShowRow> = {
    sorts: showSorts,
    defaultSort,
    searchText: showSearchText,
    filters: [showFilters.year, showFilters.sbd],
    pageSize: 25,
  };
  const result = queryTable(rows, spec, toTableState(params, showFilterIds));

  return (
    <div className="detail-page flex flex-col gap-6">
      <PageHeader
        crumbs={crumbs}
        cover={<ArtistCover artist={artist} />}
        title={title}
        meta={meta}
        stats={stats}
        aside={aside}
        actions={
          <FavoriteButton
            target={{ kind: 'artist', id: artist.id }}
            name={artist.name}
            variant="action"
          />
        }
      >
        {/* Every list of shows filters by year with its chart, never a dropdown. */}
        <YearChart
          counts={showStats(rows).byYear}
          noun="show"
          selectedYear={params.year as string | undefined}
          hrefFor={(year) => tableHref(pathname, params, { year })}
        />
      </PageHeader>
      <DataTable
        pathname={pathname}
        params={params}
        spec={spec}
        result={result}
        columns={columns}
        rowKey={(r) => r.id}
        rowHref={(r) => r.href}
        noun="show"
        searchPlaceholder="Search venues, cities, dates"
        chipFilters={['year']}
      />
    </div>
  );
}
