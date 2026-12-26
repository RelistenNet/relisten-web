'use client';

import type { ReactNode } from 'react';
import { ChevronsDownUpIcon, ChevronsUpDownIcon } from 'lucide-react';
import { playlistSearchParams } from '@/lib/searchParams/playlistSearchParams';
import Tooltip from '@/ui/base/Tooltip';

// A playlist page's text, all of it (the default, as the editor lays it out) or
// compact (`?text=compact`): in the URL (so a link can share it), and switched
// shallowly, with no server render: the page's CSS shows it (globals.css,
// `.prose-clamp`).

const useFullText = () => {
  const [{ text }, setParams] = playlistSearchParams.useQueryStates({
    shallow: true,
    scroll: false,
  });
  return [
    text !== 'compact',
    // Full is the default: back to it is the clean URL.
    (full: boolean) => setParams({ text: full ? 'full' : 'compact' }),
  ] as const;
};

/** Marks what it wraps (laid out as if it weren't there) with the page's choice. */
export function FullTextScope({ children }: { children: ReactNode }) {
  const [full] = useFullText();
  return (
    <div className="contents" data-full-text={full || undefined}>
      {children}
    </div>
  );
}

/** Beside the play buttons, as quiet as they are: an icon, its label in a tooltip. */
export default function TextToggle() {
  const [full, setFull] = useFullText();
  const Icon = full ? ChevronsDownUpIcon : ChevronsUpDownIcon;
  const label = full ? 'Collapse Text' : 'Show All Text';
  return (
    <Tooltip content={label} align="top">
      <button
        type="button"
        onClick={() => setFull(!full)}
        aria-pressed={!full}
        aria-label="Collapse Text"
        className="
          inline-flex rounded-full p-2 text-text-muted transition-colors hover:bg-surface-hover
          hover:text-text-primary focus-visible:outline-2 focus-visible:outline-offset-2
          focus-visible:outline-accent
        "
      >
        <Icon className="size-4.5 shrink-0" aria-hidden />
      </button>
    </Tooltip>
  );
}
