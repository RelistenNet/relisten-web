'use client';

import { type KeyboardEvent, type PointerEvent, useRef, useState } from 'react';
import cn from '@/lib/cn';
import { parseTimestamp } from '@/lib/guideMarkdown/timestamps';
import { durationToHHMMSS } from '@/lib/utils';
import BufferedRanges from './BufferedRanges';
import OutsideRange, { RangeBand } from './OutsideRange';
import { playSongRows, seek } from './commands';
import { playableRange } from './queue/model';
import {
  readPlayback,
  usePlayback,
  usePlaybackFrame,
  usePlaybackTransition,
  useQueue,
} from './hooks';
import { useSongQueue } from './SongQueue';

const KEY_STEP = 5; // seconds per arrow key
/** The shortest range the server takes, in seconds (MIN_RANGE_MS). */
const MIN_RANGE = 5;
/** A dragged end within this much of the bar of the playhead lands on it. */
const SNAP = 0.015;

/** A range to save, in ms into the file: null for the file's own start or end. */
export type TrimRange = { startMs: number | null; endMs: number | null };

type End = 'start' | 'end';

const time = (seconds: number) => durationToHHMMSS(Math.round(seconds));

/**
 * Where a dragged trim handle lands: on the playhead, when this entry is
 * playing and it's close, except at the file's own edges, which win, so
 * dragging an end all the way out always clears it.
 */
export function trimLanding(t: number, playhead: number | null, duration: number): number {
  if (t <= 0 || t >= duration) return t;
  return playhead !== null && Math.abs(t - playhead) < duration * SNAP ? playhead : t;
}

/**
 * A queue entry's scrubber under its titles (a playlist's track card). It's the
 * whole file, a trimmed entry's range drawn on it, and shows whether or not the
 * entry is playing, so a card's layout never moves. While it's the current
 * entry: click or drag to seek (on release, so a drag doesn't seek on every
 * move), arrow keys step 5s, Home/End go to the range's ends. Otherwise a press
 * plays the rows from this entry at that point, as a timestamp link does.
 *
 * With `onTrim` (the editor) it's also the trim control: a handle at each end of
 * the range to drag, and the range's times under it, each a click away from
 * being typed. Each change is saved as it's made.
 *
 * It spans the card: the bar is absolutely placed with only its sides set, so
 * it takes its width from the nearest positioned ancestor (the card) and its
 * height from where it sits, under the titles; a spacer keeps that room, and is
 * the `--entry-bar` anchor a card's click-to-play area ends at (the card scopes it).
 */
export default function EntryProgress({
  queueKey,
  title,
  fallbackDuration,
  start,
  end,
  onTrim,
}: {
  queueKey: string;
  /** For screen readers: "Seek <title>". */
  title: string;
  /** The catalog's length, until the file's is known. */
  fallbackDuration?: number;
  /** The entry's range, in seconds into the file. */
  start?: number;
  end?: number;
  onTrim?: (range: TrimRange) => void;
}) {
  const isCurrent = useQueue((q) => q.current?.key === queueKey);
  const rows = useSongQueue();
  // Whole seconds, for the slider's value: renders once a second, as a
  // transition. The fill is painted per frame instead (usePlaybackFrame).
  const second = usePlaybackTransition((p) => (isCurrent ? Math.round(p.currentTime) : 0));
  const fileDuration = usePlayback((p) => (isCurrent ? p.duration : 0));
  const duration =
    Number.isFinite(fileDuration) && fileDuration > 0 ? fileDuration : (fallbackDuration ?? 0);
  // Gestures in progress, until they end: ephemeral, so local state. A seek's
  // drag; an end being dragged; an end's time being typed.
  const [dragging, setDragging] = useState<number | null>(null);
  const [trimming, setTrimming] = useState<{ which: End; time: number } | null>(null);
  const [typing, setTyping] = useState<End | null>(null);
  const rowRef = useRef<HTMLDivElement>(null);
  const fillRef = useRef<HTMLDivElement>(null);
  const playheadRef = useRef<HTMLDivElement>(null);
  usePlaybackFrame((p) => {
    if (!duration) return;
    const now = dragging ?? (isCurrent ? p.currentTime : 0);
    const percent = `${Math.min(1, now / duration) * 100}%`;
    if (fillRef.current) fillRef.current.style.width = percent;
    if (playheadRef.current) playheadRef.current.style.left = percent;
  });
  if (!duration) return null;

  // What plays: a trimmed entry's range (as the queue plays it), else the file.
  // While an end is being dragged, the range drawn is where it would be.
  const range = playableRange(start, end, duration);
  const first = range.start ?? 0;
  const last = range.end ?? duration;
  const shownFirst = trimming?.which === 'start' ? trimming.time : first;
  const shownLast = trimming?.which === 'end' ? trimming.time : last;
  const inRange = (t: number) => Math.min(last, Math.max(first, t));
  const playable = isCurrent || !!rows?.items.some((i) => i.key === queueKey);
  const go = (t: number) => {
    if (isCurrent) seek(inRange(t));
    else if (rows && playable) playSongRows({ ...rows, startKey: queueKey, startTime: inRange(t) });
  };
  const along = (clientX: number) => {
    const rect = rowRef.current?.getBoundingClientRect();
    if (!rect) return 0;
    return Math.min(1, Math.max(0, (clientX - rect.left) / rect.width)) * duration;
  };
  const shown = Math.round(dragging ?? (isCurrent ? second : first));
  const pct = (t: number) => `${(t / duration) * 100}%`;
  // The range drawn and timed: a trimmed entry's, or, while one's being trimmed, the new one.
  const ranged = shownFirst > 0 || shownLast < duration;
  const timed = ranged || !!onTrim;

  /** An end moved to `t`: kept 5 s from the other end and inside the file. */
  const fit = (which: End, t: number) =>
    which === 'start'
      ? Math.min(Math.max(0, t), last - MIN_RANGE)
      : Math.max(Math.min(duration, t), first + MIN_RANGE);
  const snap = (t: number) =>
    trimLanding(t, isCurrent ? readPlayback().currentTime : null, duration);
  const trim = (which: End, t: number) => {
    if (!onTrim) return;
    const s = which === 'start' ? fit('start', t) : first;
    const e = which === 'end' ? fit('end', t) : last;
    onTrim({
      startMs: s <= 0 ? null : Math.round(s * 1000),
      endMs: e >= duration ? null : Math.round(e * 1000),
    });
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!isCurrent) {
      if (e.key !== 'Enter' && e.key !== ' ' && e.key !== 'Home') return;
      e.preventDefault();
      go(first);
      return;
    }
    const now = readPlayback().currentTime;
    const target =
      e.key === 'ArrowRight' || e.key === 'ArrowUp'
        ? now + KEY_STEP
        : e.key === 'ArrowLeft' || e.key === 'ArrowDown'
          ? now - KEY_STEP
          : e.key === 'Home'
            ? first
            : e.key === 'End'
              ? last - 1
              : null;
    if (target === null) return;
    e.preventDefault();
    go(target);
  };

  // A trim handle: just outside the range, against its own edge (the start's
  // right side at the start, the end's left side at the end), so they never overlap.
  const handle = (which: End) => {
    const value = which === 'start' ? shownFirst : shownLast;
    return (
      <div
        role="slider"
        tabIndex={0}
        aria-label={which === 'start' ? `Start of ${title}` : `End of ${title}`}
        aria-valuemin={0}
        aria-valuemax={Math.round(duration)}
        aria-valuenow={Math.round(value)}
        aria-valuetext={time(value)}
        className={`
          absolute top-1/2 z-20 h-5 w-2.5 -translate-y-1/2 cursor-ew-resize touch-none bg-accent
          ring-2 ring-surface outline-none focus-visible:ring-text-primary
          ${which === 'start' ? '-translate-x-full rounded-l-sm' : 'rounded-r-sm'}
        `}
        style={{ left: pct(value) }}
        onPointerDown={(e) => {
          e.stopPropagation();
          e.currentTarget.setPointerCapture(e.pointerId);
          setTrimming({ which, time: value });
        }}
        onPointerMove={(e) =>
          trimming?.which === which &&
          setTrimming({ which, time: fit(which, snap(along(e.clientX))) })
        }
        onPointerUp={() => {
          if (trimming?.which !== which) return;
          trim(which, trimming.time);
          setTrimming(null);
        }}
        onPointerCancel={() => setTrimming(null)}
        onKeyDown={(e) => {
          const step = e.shiftKey ? 10 : 1;
          const by =
            e.key === 'ArrowRight' || e.key === 'ArrowUp'
              ? step
              : e.key === 'ArrowLeft' || e.key === 'ArrowDown'
                ? -step
                : 0;
          if (!by) return;
          e.preventDefault();
          trim(which, value + by);
        }}
      />
    );
  };

  // A range's time under the bar. In the editor it's a button that turns into
  // a field: type a time, Enter or leave it to save, Escape to keep it.
  const rangeTime = (which: End) => {
    const value = which === 'start' ? shownFirst : shownLast;
    // Within 5% of the file's own ends there's no room outside the range for it.
    const edge = which === 'start' ? value / duration < 0.05 : value / duration > 0.95;
    const place =
      which === 'start'
        ? edge
          ? 'absolute left-0'
          : 'absolute -translate-x-full pr-1'
        : edge
          ? 'absolute right-0'
          : 'absolute pl-1';
    const style = edge ? undefined : { left: pct(value) };
    if (onTrim && typing === which) {
      const commit = (input: HTMLInputElement) => {
        const seconds = parseTimestamp(input.value);
        setTyping(null);
        if (seconds !== null && Math.abs(seconds - value) >= 0.5) trim(which, seconds);
      };
      return (
        <span className={place} style={style}>
          <input
            // oxlint-disable-next-line jsx-a11y/no-autofocus -- opened by the click that asked for it
            autoFocus
            aria-label={which === 'start' ? `Start of ${title}` : `End of ${title}`}
            defaultValue={time(value)}
            inputMode="numeric"
            className="w-14 rounded border border-hairline bg-surface px-1 text-xs tabular-nums"
            onBlur={(e) => commit(e.currentTarget)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commit(e.currentTarget);
              if (e.key === 'Escape') setTyping(null);
            }}
          />
        </span>
      );
    }
    if (onTrim)
      return (
        // Placed by a span: a track card makes every button in it relative (to
        // sit over its click-to-play area), which would undo the button's own placing.
        <span className={place} style={style}>
          <button
            type="button"
            title="Type a time"
            className="rounded hover:text-text-primary"
            onClick={() => setTyping(which)}
          >
            {time(value)}
          </button>
        </span>
      );
    return (
      <span className={place} style={style}>
        {time(value)}
      </span>
    );
  };

  return (
    <div className={cn('mt-1.5 [anchor-name:--entry-bar]', timed ? 'h-8' : 'h-4')}>
      {/* Above the card's click-to-play area (z-10), so a press seeks instead. */}
      <div className="absolute inset-x-card-x z-10" data-no-drag={onTrim ? '' : undefined}>
        <div ref={rowRef} className="relative flex h-4 items-center">
          <div
            role="slider"
            tabIndex={playable ? 0 : -1}
            aria-label={`Seek ${title}`}
            aria-valuemin={0}
            aria-valuemax={Math.round(duration)}
            aria-valuenow={shown}
            aria-valuetext={`${time(shown)} of ${time(duration)}`}
            // A 16px hit area; the bar itself is 6px (8px on hover), thick enough to
            // tell a trimmed entry's range from the parts that don't play.
            className={`
              group/seek relative flex h-4 min-w-0 flex-1 touch-none items-center rounded-full
              outline-none
              focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent
              ${playable ? 'cursor-pointer' : ''}
            `}
            onPointerDown={(e) => {
              if (!playable) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              setDragging(inRange(along(e.clientX)));
            }}
            onPointerMove={(e) => dragging !== null && setDragging(inRange(along(e.clientX)))}
            onPointerUp={(e) => {
              if (dragging === null) return;
              go(along(e.clientX));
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
              {ranged && <RangeBand duration={duration} start={shownFirst} end={shownLast} />}
              {isCurrent && <BufferedRanges duration={duration} />}
              {(isCurrent || dragging !== null) && (
                <div ref={fillRef} className="absolute inset-y-0 left-0 bg-accent" />
              )}
              {ranged && <OutsideRange duration={duration} start={shownFirst} end={shownLast} />}
            </div>
            {/* The playhead, as the player bar's: beside the bar, which clips what's in it. */}
            {(isCurrent || dragging !== null) && (
              <div
                ref={playheadRef}
                className="
                  pointer-events-none absolute top-1/2 h-3 w-[3px] -translate-1/2 bg-text-primary
                "
              />
            )}
          </div>
          {onTrim && handle('start')}
          {onTrim && handle('end')}
        </div>
        {timed && (
          // Under the bar, framing the range from outside: the start's time ends
          // at its edge, the end's begins at its edge, so they never collide.
          <div className="relative h-4 text-xs leading-4 text-text-muted tabular-nums">
            {rangeTime('start')}
            {rangeTime('end')}
          </div>
        )}
      </div>
    </div>
  );
}
