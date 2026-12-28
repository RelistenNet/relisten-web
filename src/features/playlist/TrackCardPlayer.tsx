'use client';

import type { ReactNode } from 'react';
import type { PlayableTrack } from '@/domain/types';
import { useEntryElapsed } from '@/player/useEntryElapsed';
import PlayTrackButton, { PlayTrackRow } from '@/player/PlayTrackButton';
import QueueButtons from '@/player/QueueButtons';
import QueueMenu from '@/player/QueueMenu';
import cn from '@/lib/cn';
import { durationToHHMMSS } from '@/lib/utils';
import { songRowItem, type SongRowSource } from '@/player/queue/items';

/** What a card's player reads of its entry: the track, its show, the entry's queue key. */
type CardEntry = SongRowSource & { queueKey: string; track: PlayableTrack };

/**
 * A track card's player parts, around what the server rendered (`children`: the
 * title, length, show line and note): the click-to-play area and play button, the
 * queue buttons and menu, and the progress bar. One client component per card,
 * so the entry crosses to the browser once, not once per part (a long playlist's
 * page would otherwise outgrow its payload).
 */
export default function TrackCardPlayer({
  entry,
  name,
  length,
  menu,
  children,
}: {
  entry: CardEntry;
  /** "Scarlet Begonias, 1977-05-08": what its buttons are labeled for. */
  name: string;
  /** Seconds the entry plays (its range, else the track), under the play button. */
  length?: number;
  /** The editor's menu in the queue menu's place. */
  menu?: ReactNode;
  children: ReactNode;
}) {
  const item = songRowItem(entry);
  return (
    <>
      {/* Down to the scrubber's bottom (EntryProgress's anchor, whose first 1rem is the
      bar), and no further: the times and the note under it aren't for playing. The
      whole card without a scrubber, or in a browser without CSS anchors. */}
      <PlayTrackRow
        row={entry}
        track={entry.track}
        className="bottom-[calc(anchor(--entry-bar_top,1rem)-1rem)]"
      />
      {/* The length under the play button, or where playback is while it's the
      current track: it may run wider than the button, centered on it. */}
      <div className="flex w-play-button shrink-0 flex-col items-center">
        <PlayTrackButton row={entry} track={entry.track} label={`Play ${name}`} />
        <ElapsedOrLength queueKey={entry.queueKey} length={length} />
      </div>
      {children}
      <div className="shrink-0 self-start">
        <div className="flex items-center gap-1">
          {entry.track.mp3Url && (
            <QueueButtons
              item={item}
              name={name}
              className={`
              opacity-0 transition-opacity group-focus-within/cell:opacity-100
              group-hover/cell:opacity-100 max-sm:hidden
            `}
            />
          )}
          {/* Faded until the row is hovered or focused (or its menu is open); always
        shown on touch screens, which can't hover. The editor's menu takes its place. */}
          {menu ?? (
            <QueueMenu
              item={item}
              name={name}
              className={`
              opacity-0 transition-opacity group-focus-within/cell:opacity-100
              group-hover/cell:opacity-100 data-popup-open:opacity-100 pointer-coarse:opacity-100
            `}
            />
          )}
        </div>
      </div>
    </>
  );
}

const fmt = (seconds: number | undefined) =>
  seconds ? durationToHHMMSS(Math.round(seconds)) : '—';

/** The track's length, or, while it's the current track, where playback is in it. */
function ElapsedOrLength({ queueKey, length }: { queueKey: string; length?: number }) {
  const elapsed = useEntryElapsed(queueKey);
  return (
    <span
      className={cn(
        'text-xs leading-tight whitespace-nowrap tabular-nums',
        elapsed === null ? 'text-text-muted' : 'font-medium text-accent'
      )}
    >
      {elapsed === null ? fmt(length) : durationToHHMMSS(elapsed)}
    </span>
  );
}
