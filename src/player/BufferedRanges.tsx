'use client';

import { usePlaybackTransition } from './hooks';

type Span = [from: number, to: number];

/** Percent of the track, in 0.1% steps: finer than a scrubber shows. */
const percent = (seconds: number, duration: number) =>
  Math.round(Math.min(1, Math.max(0, seconds / duration)) * 1000) / 10;

const sameSpans = (a: Span[], b: Span[]) =>
  a.length === b.length && a.every(([from, to], i) => from === b[i][0] && to === b[i][1]);

/**
 * What of the current entry has loaded, as lighter spans along a scrubber's
 * track, behind its fill. The ranges grow as audio arrives; rounded to what the
 * bar can show, they re-render only when a span visibly moves, at transition
 * priority (usePlaybackTransition). Place it in the track, which must be positioned.
 */
export default function BufferedRanges({ duration }: { duration: number }) {
  const spans = usePlaybackTransition(
    (p): Span[] =>
      duration > 0
        ? p.buffered.map(([start, end]) => [percent(start, duration), percent(end, duration)])
        : [],
    sameSpans
  );
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0">
      {spans.map(([from, to], i) => (
        <div
          // Ranges only grow or merge; their order is stable.
          key={i}
          className="absolute inset-y-0 bg-text-primary/20"
          style={{ left: `${from}%`, width: `${to - from}%` }}
        />
      ))}
    </div>
  );
}
