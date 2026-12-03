'use client';

import { useMemo, useRef, useState } from 'react';

// Which items of a list are selected, for acting on several at once (the
// playlist editor's tracks; any list). Knows nothing of what the items are: only
// their IDs, in the list's order, which is what a range (Shift) runs along.

export type Selection = {
  /** The selected IDs that are still in the list, in its order. */
  ids: string[];
  count: number;
  isSelected(id: string): boolean;
  /** Flips one; with `range`, sets everything from the last one flipped to it the same way. */
  toggle(id: string, opts?: { range?: boolean }): void;
  selectAll(): void;
  clear(): void;
};

export function useSelection(orderedIds: readonly string[]): Selection {
  const [picked, setPicked] = useState<ReadonlySet<string>>(() => new Set());
  const anchor = useRef<string | null>(null);
  // Read against the list as it is: an item that's gone (removed, undone, changed
  // elsewhere) stops counting, with nothing to clean up.
  const ids = useMemo(() => orderedIds.filter((id) => picked.has(id)), [orderedIds, picked]);
  const selected = useMemo(() => new Set(ids), [ids]);

  return {
    ids,
    count: ids.length,
    isSelected: (id) => selected.has(id),
    toggle(id, { range = false } = {}) {
      const on = !selected.has(id);
      const from = anchor.current === null ? -1 : orderedIds.indexOf(anchor.current);
      const to = orderedIds.indexOf(id);
      const span =
        range && from >= 0 && to >= 0
          ? orderedIds.slice(Math.min(from, to), Math.max(from, to) + 1)
          : [id];
      anchor.current = id;
      setPicked(() => {
        const next = new Set(selected);
        for (const s of span) {
          if (on) next.add(s);
          else next.delete(s);
        }
        return next;
      });
    },
    selectAll: () => setPicked(new Set(orderedIds)),
    clear() {
      anchor.current = null;
      setPicked(new Set());
    },
  };
}
