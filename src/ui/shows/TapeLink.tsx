'use client';

// The only client part of a tape card. The tape is picked client-side
// (`?source=`, which the browse layout doesn't re-render for), so which card is
// selected is decided here, and the card styles itself from the link with
// `:has()`.

import { Link, useLinkStatus } from '@timber-js/app/client';
import { createContext, useContext, type ReactNode } from 'react';
import { sourceSearchParamsLoader } from '@/lib/searchParams/sourceSearchParam';
import { fromSourceParam } from '@/lib/sourceParam';

const SelectedTape = createContext<string | undefined>(undefined);

/** `ids` in display order: without a matching `?source=`, the first is selected (as `activeTape`). */
export function SelectedTapeProvider({ ids, children }: { ids: string[]; children: ReactNode }) {
  const [{ source }] = sourceSearchParamsLoader.useQueryStates();
  const wanted = fromSourceParam(source);
  const selected = ids.find((id) => id === wanted) ?? ids[0];
  return <SelectedTape value={selected}>{children}</SelectedTape>;
}

const BAR = 'absolute inset-y-0 left-0 w-2';

/** The bar at the card's left edge: pulsing while the tape loads, solid once it's selected. */
function Bar({ selected }: { selected: boolean }) {
  const { isPending } = useLinkStatus();
  if (isPending) {
    return <span data-pending aria-hidden className={`${BAR} animate-pulse bg-relisten-600/30`} />;
  }
  return selected ? <span aria-hidden className={`${BAR} bg-accent`} /> : null;
}

/**
 * Selects the tape. Its `::after` covers the card (the nearest positioned
 * ancestor), so the whole card is the link's target while the card's other
 * links and disclosures sit above it.
 */
export function TapeLink({
  sourceId,
  href,
  label,
  children,
}: {
  sourceId: string;
  href: string;
  label: string;
  children: ReactNode;
}) {
  const selected = useContext(SelectedTape) === sourceId;
  return (
    <Link
      href={href}
      prefetch={false}
      aria-label={label}
      aria-current={selected ? 'true' : undefined}
      className="
        flex items-center gap-2 font-medium
        after:absolute after:inset-0 after:content-['']
        focus-visible:outline-none focus-visible:after:outline-2
        focus-visible:after:-outline-offset-2
        focus-visible:after:outline-accent
      "
    >
      <Bar selected={selected} />
      {children}
    </Link>
  );
}
