import type { ReactNode } from 'react';
import type { FacetOption } from '@/ui/table/query';

export type Column<Row> = {
  id: string;
  label: string;
  /** Sortable when the table spec has a sort with this id. */
  sortable?: boolean;
  /** Direction on first click (default ascending). */
  firstDir?: 'asc' | 'desc';
  /**
   * Sorted one way only (by a server that offers no other): the header always
   * links to `firstDir` rather than flipping on a second click.
   */
  oneWay?: boolean;
  /**
   * For a column showing several fields: one sort link per field in the
   * header ("Date · Venue"). Replaces `label`/`sortable` for the header.
   */
  sorts?: { id: string; label: string; firstDir?: 'asc' | 'desc' }[];
  align?: 'left' | 'right';
  /** Header text for screen readers only (an icon column, say). */
  srOnlyLabel?: boolean;
  /**
   * Width class for the column (e.g. "w-20"). Tables use a fixed layout, so
   * widths never shift with the rows on screen; leave one column without a
   * width to take the remaining space.
   */
  width?: string;
  /** Classes for its cells, over the table's (`pr-0` for a button column, say). */
  cellClassName?: string;
  /** Hide on narrow screens. */
  hideBelow?: 'sm' | 'md' | 'lg';
  /** Show only on narrow screens (a fallback for what a wider column holds). */
  showBelow?: 'sm' | 'md';
  /**
   * Draw a bar beside the number, its length the row's value over `max` (the
   * largest across every row, not just this page, so pages compare).
   */
  bar?: { value: (row: Row) => number; max: number };
  cell: (row: Row) => ReactNode;
};

/** A filter as the (client) toolbar sees it: serializable, options precomputed. */
export type ToolbarFilter =
  | { kind: 'select'; id: string; label: string; options: FacetOption[] }
  | { kind: 'toggle'; id: string; label: string }
  /** Set elsewhere on the page (a year chart): shown only while active, as a removable chip. */
  | { kind: 'chip'; id: string; label: string; valueLabel?: string };
