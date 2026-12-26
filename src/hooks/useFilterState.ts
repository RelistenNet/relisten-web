'use client';

import { usePathname } from '@timber-js/app/client';
import { useCallback, useMemo } from 'react';
import {
  SORT_DIRECTION,
  type FilterState,
  type SortByMode,
  getFilterKey,
  getFilterCookie,
} from '@/lib/filterCookies';

// An unset alpha sort reads as descending, so its first toggle goes ascending.
const invertAlpha = (sort?: SORT_DIRECTION) =>
  sort === SORT_DIRECTION.asc ? SORT_DIRECTION.desc : SORT_DIRECTION.asc;

export function useFilterState(filterKey?: string, defaultSortBy: SortByMode = 'popularity') {
  const pathname = usePathname();

  const key = useMemo(() => filterKey || getFilterKey(pathname), [pathname, filterKey]);

  const cookie = getFilterCookie(key);
  const [cookieValue, setCookieValue] = cookie.useCookie();

  const filters = useMemo(() => {
    if (cookieValue && Object.keys(cookieValue).length > 0) {
      return cookieValue;
    }
    return {} as FilterState;
  }, [cookieValue]);

  const toggleSbd = useCallback(() => {
    const { sbd, ...rest } = filters;
    setCookieValue(sbd ? rest : { ...rest, sbd: true });
  }, [filters, setCookieValue]);

  const clearFilters = useCallback(() => {
    setCookieValue({});
  }, [setCookieValue]);

  const setSortBy = useCallback(
    (mode: SortByMode) => {
      const currentMode = filters.sortBy ?? defaultSortBy;
      if (currentMode === mode) {
        setCookieValue({ ...filters, sortBy: mode, alpha: invertAlpha(filters.alpha) });
      } else {
        setCookieValue({ ...filters, sortBy: mode });
      }
    },
    [filters, setCookieValue, defaultSortBy]
  );

  return {
    toggleSbd,
    clearFilters,
    setSortBy,
    alphaAsc: filters.alpha === SORT_DIRECTION.asc,
    sbdOnly: filters.sbd === true,
    sortBy: (filters.sortBy ?? defaultSortBy) as SortByMode,
  };
}
