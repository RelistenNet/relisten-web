'use client';

import { useEffect, useState } from 'react';
import { SearchIcon } from 'lucide-react';
import { Popover, PopoverTrigger, PopoverContent } from '@/ui/base/shadcn/popover';
import SearchPanel from '@/ui/search/SearchPanel';

// The nav bar's search (⌘K): the search box (SearchPanel) in a popover.

export default function GlobalSearch() {
  const [open, setOpen] = useState(false);

  // ⌘K / Ctrl+K anywhere opens and closes it.
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === 'k' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    document.addEventListener('keydown', down);
    return () => document.removeEventListener('keydown', down);
  }, []);

  return (
    <Popover open={open} onOpenChange={setOpen} align="end" sideOffset={8}>
      <PopoverTrigger
        aria-label="Search"
        className="
          nav-btn cursor-pointer
          lg:mr-1 lg:h-8 lg:gap-2 lg:rounded-md lg:border lg:border-hairline lg:bg-surface-elevated
          lg:px-3 lg:text-xs lg:text-text-muted lg:hover:bg-surface-hover
        "
      >
        <SearchIcon aria-hidden className="size-4 lg:size-3.5" />
        <span className="hidden lg:inline">Search</span>
        <kbd
          className="
            pointer-events-none ml-1 hidden rounded border border-hairline bg-surface-raised
            px-1.5 py-0.5 font-mono text-[10px] text-text-muted
            lg:inline-block
          "
        >
          ⌘K
        </kbd>
      </PopoverTrigger>

      <PopoverContent
        // Below lg the trigger is an icon in from the edge, so an end-aligned panel
        // would run off the left of a phone: pin it to the viewport's right gutter.
        className="w-[min(420px,calc(100vw-1rem))] p-0 max-lg:right-2! max-lg:left-auto!"
        arrowClassName="hidden"
      >
        {/* Mounted only while open, so closing clears the query. */}
        <SearchPanel autoFocus onNavigate={() => setOpen(false)} />
      </PopoverContent>
    </Popover>
  );
}
