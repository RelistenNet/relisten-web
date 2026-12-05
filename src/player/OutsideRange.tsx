'use client';

import type { PointerEvent } from 'react';

const percent = (seconds: number, duration: number) =>
  Math.min(100, Math.max(0, (seconds / duration) * 100));

/**
 * The parts that don't play: opaque, so neither the fill nor the track shows
 * through, and hatched, so both ends read alike as disabled.
 */
const DISABLED = {
  backgroundColor: 'var(--color-surface)',
  backgroundImage:
    'repeating-linear-gradient(135deg, color-mix(in oklab, var(--color-text-primary) 28%, transparent) 0 1.5px, transparent 1.5px 4px)',
};

/** A press in a part that doesn't play seeks nowhere. */
const ignore = (e: PointerEvent) => e.stopPropagation();

/**
 * The part of a scrubber's file its entry plays, as a darker band along the
 * track, so the range's end shows where the bar is still empty. Place it in
 * the track before the fill (and OutsideRange after it).
 */
export function RangeBand({
  duration,
  start,
  end,
}: {
  duration: number;
  start?: number;
  end?: number;
}) {
  if (!duration || (start === undefined && end === undefined)) return null;
  const from = percent(start ?? 0, duration);
  const to = percent(end ?? duration, duration);
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-y-0 bg-text-primary/20"
      style={{ left: `${from}%`, width: `${to - from}%` }}
    />
  );
}

/**
 * Dims the parts of a scrubber's file outside its entry's range (a playlist
 * entry's trim), over the fill, and takes presses there so they don't seek.
 * Seeks that still land outside (a drag released there) the engine keeps
 * inside the range. Place it in the track, which must be positioned, after the fill.
 * `passive` lets presses through (the trim bar, where a press there moves a handle).
 */
export default function OutsideRange({
  duration,
  start,
  end,
  passive = false,
}: {
  duration: number;
  start?: number;
  end?: number;
  passive?: boolean;
}) {
  if (!duration) return null;
  const className = passive
    ? 'pointer-events-none absolute inset-y-0'
    : 'absolute inset-y-0 cursor-not-allowed';
  const onPointerDown = passive ? undefined : ignore;
  return (
    <>
      {start !== undefined && start > 0 && (
        <div
          aria-hidden
          onPointerDown={onPointerDown}
          className={`${className} left-0`}
          style={{ ...DISABLED, width: `${percent(start, duration)}%` }}
        />
      )}
      {end !== undefined && end < duration && (
        <div
          aria-hidden
          onPointerDown={onPointerDown}
          className={`${className} right-0`}
          style={{ ...DISABLED, left: `${percent(end, duration)}%` }}
        />
      )}
    </>
  );
}
