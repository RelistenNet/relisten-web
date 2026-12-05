'use client';

import { type KeyboardEvent, type PointerEvent, useRef, useState } from 'react';
import { durationToHHMMSS } from '@/lib/utils';
import BufferedRanges from './BufferedRanges';
import OutsideRange, { RangeBand } from './OutsideRange';
import { playSongRows, seek } from './commands';
import { playableRange } from './queue/items';
import {
  readPlayback,
  usePlayback,
  usePlaybackFrame,
  usePlaybackTransition,
  useQueue,
} from './hooks';
import { useSongQueue } from './SongQueue';

const KEY_STEP = 5; // seconds per arrow key

/**
 * A queue entry's scrubber under its titles (a playlist's track card). It's the whole file, a trimmed entry's range drawn
 * on it, and shows whether or not the entry is playing, so a card's layout
 * never moves. While it's the current entry: click or drag to seek (on
 * release, so a drag doesn't seek on every move), arrow keys step 5s, Home/End
 * go to the range's ends. Otherwise a press plays the rows from this entry at
 * that point, as a timestamp link does.
 *
 * It spans the card: the bar is absolutely placed with only its sides set, so
 * it takes its width from the nearest positioned ancestor (the card) and its
 * height from where it sits, under the titles; a spacer keeps that room.
 */
export default function EntryProgress({
  queueKey,
  title,
  fallbackDuration,
  start,
  end,
}: {
  queueKey: string;
  /** For screen readers: "Seek <title>". */
  title: string;
  /** The catalog's length, until the file's is known. */
  fallbackDuration?: number;
  /** The entry's range, in seconds into the file. */
  start?: number;
  end?: number;
}) {
  const isCurrent = useQueue((q) => q.current?.key === queueKey);
  const rows = useSongQueue();
  // Whole seconds, for the slider's value: renders once a second, as a
  // transition. The fill is painted per frame instead (usePlaybackFrame).
  const second = usePlaybackTransition((p) => (isCurrent ? Math.round(p.currentTime) : 0));
  const fileDuration = usePlayback((p) => (isCurrent ? p.duration : 0));
  const duration =
    Number.isFinite(fileDuration) && fileDuration > 0 ? fileDuration : (fallbackDuration ?? 0);
  // Where a drag is, until it's released: ephemeral, so local state.
  const [dragging, setDragging] = useState<number | null>(null);
  const fillRef = useRef<HTMLDivElement>(null);
  usePlaybackFrame((p) => {
    if (!fillRef.current || !duration) return;
    const time = dragging ?? (isCurrent ? p.currentTime : 0);
    fillRef.current.style.width = `${Math.min(1, time / duration) * 100}%`;
  });
  if (!duration) return null;

  // What plays: a trimmed entry's range (as the queue plays it), else the file.
  const range = playableRange(start, end, duration);
  const first = range.start ?? 0;
  const last = range.end ?? duration;
  const inRange = (time: number) => Math.min(last, Math.max(first, time));
  const playable = isCurrent || !!rows?.items.some((i) => i.key === queueKey);
  const go = (time: number) => {
    if (isCurrent) seek(inRange(time));
    else if (rows && playable)
      playSongRows({ ...rows, startKey: queueKey, startTime: inRange(time) });
  };
  const at = (e: PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return inRange(Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width)) * duration);
  };
  const shown = Math.round(dragging ?? (isCurrent ? second : first));
  const trimmed = range.start !== undefined || range.end !== undefined;
  const pct = (time: number) => `${(time / duration) * 100}%`;
  // Within 5% of the file's own ends there's no room outside the range for its time.
  const startEdge = first / duration < 0.05;
  const endEdge = last / duration > 0.95;

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!isCurrent) {
      if (e.key !== 'Enter' && e.key !== ' ' && e.key !== 'Home') return;
      e.preventDefault();
      go(first);
      return;
    }
    const time = readPlayback().currentTime;
    const target =
      e.key === 'ArrowRight' || e.key === 'ArrowUp'
        ? time + KEY_STEP
        : e.key === 'ArrowLeft' || e.key === 'ArrowDown'
          ? time - KEY_STEP
          : e.key === 'Home'
            ? first
            : e.key === 'End'
              ? last - 1
              : null;
    if (target === null) return;
    e.preventDefault();
    go(target);
  };

  return (
    <div className={trimmed ? 'mt-1.5 h-8' : 'mt-1.5 h-4'}>
      {/* Above the card's click-to-play area (z-10), so a press seeks instead. */}
      <div className="absolute inset-x-card-x z-10">
        <div className="flex h-4 items-center">
          <div
            role="slider"
            tabIndex={playable ? 0 : -1}
            aria-label={`Seek ${title}`}
            aria-valuemin={0}
            aria-valuemax={Math.round(duration)}
            aria-valuenow={shown}
            aria-valuetext={`${durationToHHMMSS(shown)} of ${durationToHHMMSS(Math.round(duration))}`}
            // A 16px hit area; the bar itself is 6px (8px on hover), thick enough to
            // tell a trimmed entry's range from the parts that don't play.
            className={`
            group/seek flex h-4 min-w-0 flex-1 touch-none items-center rounded-full outline-none
            focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent
            ${playable ? 'cursor-pointer' : ''}
          `}
            onPointerDown={(e) => {
              if (!playable) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              setDragging(at(e));
            }}
            onPointerMove={(e) => dragging !== null && setDragging(at(e))}
            onPointerUp={(e) => {
              if (dragging === null) return;
              go(at(e));
              setDragging(null);
            }}
            onPointerCancel={() => setDragging(null)}
            onKeyDown={onKeyDown}
          >
            <div
              className={`
              relative h-1.5 w-full overflow-hidden rounded-full bg-hairline transition-[height]
              group-hover/seek:h-2 group-active/seek:h-2
            `}
            >
              <RangeBand duration={duration} start={range.start} end={range.end} />
              {isCurrent && <BufferedRanges duration={duration} />}
              {(isCurrent || dragging !== null) && (
                <div ref={fillRef} className="absolute inset-y-0 left-0 bg-accent" />
              )}
              <OutsideRange duration={duration} start={range.start} end={range.end} />
            </div>
          </div>
        </div>
        {trimmed && (
          // Under the bar, framing the range from outside: the start's time ends
          // at its edge, the end's begins at its edge, so they never collide. At
          // the file's own ends there's no room outside, so they sit inside.
          <div className="relative h-4 text-xs leading-4 text-text-muted tabular-nums">
            <span
              className={startEdge ? 'absolute left-0' : 'absolute -translate-x-full pr-1'}
              style={startEdge ? undefined : { left: pct(first) }}
            >
              {durationToHHMMSS(Math.round(first))}
            </span>
            <span
              className={endEdge ? 'absolute right-0' : 'absolute pl-1'}
              style={endEdge ? undefined : { left: pct(last) }}
            >
              {durationToHHMMSS(Math.round(last))}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
