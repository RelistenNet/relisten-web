'use client';

import { XIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import type { Selection } from '@/lib/useSelection';

/**
 * What to do with a list's selection: its count, the list's actions, Select All
 * and Clear. Sticks to the bottom of what scrolls, so it's in reach however far
 * down the list goes; shown only while something is selected.
 */
export default function SelectionBar({
  selection,
  total,
  noun,
  children,
}: {
  selection: Selection;
  /** How many there are to select. */
  total: number;
  /** What's selected, singular and plural ("track", "tracks"). */
  noun: [string, string];
  /** The actions (buttons, menus). */
  children: ReactNode;
}) {
  const { count, clear, selectAll } = selection;

  return (
    <div className="pointer-events-none sticky bottom-4 z-30 flex justify-center px-4">
      {count > 0 && (
        <div
          role="toolbar"
          aria-label="Selection"
          className="
            pointer-events-auto flex max-w-full flex-wrap items-center gap-1 rounded-xl
            bg-surface-raised p-1.5 text-sm shadow-lg ring-1 ring-hairline dark:shadow-none
          "
        >
          <span aria-live="polite" className="px-2 font-medium text-accent tabular-nums">
            {count} {count === 1 ? noun[0] : noun[1]} selected
          </span>
          {children}
          {count < total && (
            <button type="button" onClick={selectAll} className={BAR_BUTTON}>
              Select All
            </button>
          )}
          <button type="button" onClick={clear} aria-label="Clear selection" className={BAR_BUTTON}>
            <XIcon className="size-4" aria-hidden />
          </button>
        </div>
      )}
    </div>
  );
}

/** A selection bar's action button: the bar's look for the actions passed in, too. */
export const BAR_BUTTON = `
  inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-medium text-text-primary
  transition-colors hover:bg-surface-hover disabled:text-text-secondary disabled:opacity-40
  disabled:hover:bg-transparent
`;
