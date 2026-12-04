'use client';

import { useRef } from 'react';
import { usePlaybackFrame } from './hooks';

/**
 * What of the current entry has loaded, as lighter spans along a scrubber's
 * track (behind its fill). Painted from the playback store, not rendered: the
 * ranges arrive with progress frames, and a frame repaints only when they or
 * the length changed. Place it in the track, which must be positioned.
 */
export default function BufferedRanges({ duration }: { duration: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const painted = useRef<{ ranges: unknown; duration: number } | null>(null);
  usePlaybackFrame((p) => {
    const el = ref.current;
    if (!el) return;
    if (painted.current?.ranges === p.buffered && painted.current.duration === duration) return;
    painted.current = { ranges: p.buffered, duration };
    const spans = duration > 0 ? p.buffered : [];
    while (el.children.length > spans.length) el.lastElementChild?.remove();
    while (el.children.length < spans.length) {
      const span = document.createElement('div');
      span.className = 'absolute inset-y-0 bg-text-primary/20';
      el.append(span);
    }
    spans.forEach(([start, end], i) => {
      const span = el.children[i] as HTMLDivElement;
      const from = Math.max(0, Math.min(1, start / duration));
      const to = Math.max(from, Math.min(1, end / duration));
      span.style.left = `${from * 100}%`;
      span.style.width = `${(to - from) * 100}%`;
    });
  });
  return <div ref={ref} aria-hidden className="pointer-events-none absolute inset-0" />;
}
