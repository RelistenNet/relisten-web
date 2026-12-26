'use client';

import type { YearSummary } from '@/domain/types';
import { useFilterState } from '@/hooks/useFilterState';
import ColumnWithToggleControls from '@/ui/base/ColumnWithToggleControls';
import Count from '@/ui/base/Count';
import PopularityBadge from '@/ui/base/PopularityBadge';
import Row from '@/ui/base/Row';
import { Link, useSegmentParams } from '@timber-js/app/client';
import { href } from '@timber-js/app/routes';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { PropsWithChildren } from 'react';

type YearsColumnWithControlsProps = {
  artistSlug?: string;
  artistName?: string;
  artistYears: YearSummary[];
  /** The year to mark when the URL names none. */
  activeYear?: string;
} & PropsWithChildren;

const YearsColumnWithControls = ({
  artistSlug,
  artistName,
  artistYears,
  activeYear,
  children,
}: YearsColumnWithControlsProps) => {
  const { alphaAsc, sortBy, setSortBy, clearFilters } = useFilterState(artistSlug, 'alpha');
  const params = useSegmentParams('/(main)/(shell)/(browse)/[artistSlug]/[year]');
  const currentYear = params.year ?? activeYear;

  const dirIcon = alphaAsc ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />;

  const toggles = [
    {
      type: 'sort' as const,
      isActive: sortBy === 'alpha',
      isDefault: sortBy === 'alpha' && !alphaAsc,
      onToggle: () => setSortBy('alpha'),
      title: sortBy === 'alpha' ? (alphaAsc ? 'Oldest First' : 'Newest First') : 'Sort by date',
      label: 'Date',
      icon: sortBy === 'alpha' ? dirIcon : undefined,
    },
    {
      type: 'sort' as const,
      isActive: sortBy === 'popularity',
      onToggle: () => setSortBy('popularity'),
      title:
        sortBy === 'popularity'
          ? alphaAsc
            ? 'Least popular'
            : 'Most popular'
          : 'Sort by popularity',
      label: 'Pop',
      icon: sortBy === 'popularity' ? dirIcon : undefined,
    },
  ];

  const processedYears = [...artistYears];
  if (sortBy === 'popularity') {
    const dir = alphaAsc ? -1 : 1;
    processedYears.sort((a, b) => {
      const ap = a.popularity?.windows?.['30d']?.plays ?? 0;
      const bp = b.popularity?.windows?.['30d']?.plays ?? 0;
      return dir * (bp - ap);
    });
  } else if (!alphaAsc) {
    processedYears.reverse();
  }

  return (
    <ColumnWithToggleControls
      heading={
        artistName && artistSlug ? (
          <Link href={href('/artists/[artistSlug]', { artistSlug })} className="hover:underline">
            {artistName}
          </Link>
        ) : (
          (artistName ?? 'Years')
        )
      }
      toggles={toggles}
      filteredCount={processedYears.length}
      totalCount={artistYears.length}
      onClearFilters={clearFilters}
      subHeader={children}
    >
      {artistSlug &&
        processedYears.length > 0 &&
        processedYears.map((yearObj) => (
          <Row
            key={yearObj.id}
            href={href('/[artistSlug]/[year]', { artistSlug, year: yearObj.year })}
            active={yearObj.year === currentYear}
          >
            <div>
              <div>{yearObj.year}</div>
              <PopularityBadge popularity={yearObj.popularity} align="left" />
            </div>
            <div className="min-w-[20%] text-right text-xxs">
              <Count unit="show" value={yearObj.showCount} />
              <Count unit="tape" value={yearObj.sourceCount} />
            </div>
          </Row>
        ))}
    </ColumnWithToggleControls>
  );
};

export default YearsColumnWithControls;
