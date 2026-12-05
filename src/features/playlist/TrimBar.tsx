'use client';

import { type KeyboardEvent, type PointerEvent, useRef, useState } from 'react';
import { parseTimestamp } from '@/lib/guideMarkdown/timestamps';
import { durationToHHMMSS } from '@/lib/utils';
import { playFullTrack } from '@/player/commands';
import { readPlayback, usePlaybackFrame, useQueue } from '@/player/hooks';
import OutsideRange from '@/player/OutsideRange';
import { songRowItem } from '@/player/queue/items';
import type { PlaylistTrackRow } from './spec';

// Trim, in the editor: a track card's range, set by handles on the whole file,
// by typing times, or from where playback is. It sits where the card's scrubber
// does (docs/playlist-ranges.md). Each change is saved as it's made, one edit.

/** The shortest range the server takes, in seconds (MIN_RANGE_MS). */
const MIN = 5;
/** Seconds of lead-in before a point Hear plays from, so you hear both sides of it. */
const LEAD = { start: 3, end: 6 };

const time = (seconds: number) => durationToHHMMSS(Math.round(seconds));

const BUTTON = `
  rounded-md px-1.5 py-0.5 text-xs font-medium text-text-secondary
  hover:bg-surface-hover hover:text-text-primary disabled:pointer-events-none disabled:opacity-40
`;

/** A range to save, in ms: null for the file's own start or end. */
export type TrimRange = { startMs: number | null; endMs: number | null };

export default function TrimBar({
  row,
  onSave,
  onClose,
}: {
  row: PlaylistTrackRow;
  onSave: (range: TrimRange) => void;
  /** Done, or Escape. */
  onClose: () => void;
}) {
  const duration = row.songDuration ?? 0;
  const start = row.start ?? 0;
  const end = Math.min(row.end ?? duration, duration);
  // A handle being dragged, until it's released: ephemeral, so local state.
  const [drag, setDrag] = useState<{ which: 'start' | 'end'; time: number } | null>(null);
  const shownStart = drag?.which === 'start' ? drag.time : start;
  const shownEnd = drag?.which === 'end' ? drag.time : end;
  // The track playing in any form (its entry, or Hear's whole track): "now" is in its file.
  const playing = useQueue((q) => q.current?.item.trackId === row.track.id);
  const barRef = useRef<HTMLDivElement>(null);
  const playheadRef = useRef<HTMLDivElement>(null);
  usePlaybackFrame((p) => {
    if (playheadRef.current && duration)
      playheadRef.current.style.left = `${Math.min(1, p.currentTime / duration) * 100}%`;
  });
  if (!duration) {
    return (
      <p className="relative z-10 mt-1.5 text-xs text-text-muted">
        This track’s length isn’t known, so it can’t be trimmed.
      </p>
    );
  }

  const fit = (which: 'start' | 'end', t: number) =>
    which === 'start'
      ? Math.min(Math.max(0, t), end - MIN)
      : Math.max(Math.min(duration, t), start + MIN);
  const save = (which: 'start' | 'end', t: number) => {
    const s = which === 'start' ? fit('start', t) : start;
    const e = which === 'end' ? fit('end', t) : end;
    onSave({
      startMs: s <= 0 ? null : Math.round(s * 1000),
      endMs: e >= duration ? null : Math.round(e * 1000),
    });
  };
  const at = (e: PointerEvent) => {
    const rect = barRef.current?.getBoundingClientRect();
    if (!rect) return 0;
    return Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width)) * duration;
  };
  const pct = (t: number) => `${(t / duration) * 100}%`;
  const item = songRowItem(row);
  const hear = (t: number) => item && playFullTrack(item, Math.max(0, t));

  const handle = (which: 'start' | 'end') => {
    const value = which === 'start' ? shownStart : shownEnd;
    const onKeyDown = (e: KeyboardEvent) => {
      const step = e.shiftKey ? 10 : 1;
      const by =
        e.key === 'ArrowRight' || e.key === 'ArrowUp'
          ? step
          : e.key === 'ArrowLeft' || e.key === 'ArrowDown'
            ? -step
            : 0;
      if (!by) return;
      e.preventDefault();
      save(which, value + by);
    };
    return (
      <div
        role="slider"
        tabIndex={0}
        aria-label={which === 'start' ? 'Trim start' : 'Trim end'}
        aria-valuemin={0}
        aria-valuemax={Math.round(duration)}
        aria-valuenow={Math.round(value)}
        aria-valuetext={time(value)}
        // Outside the range, each against its own edge (the start's right side at
        // the start, the end's left side at the end), so they never overlap.
        className={`
          absolute top-1/2 z-10 h-5 w-2.5 -translate-y-1/2 cursor-ew-resize bg-accent ring-2
          ring-surface outline-none focus-visible:ring-text-primary
          ${which === 'start' ? '-translate-x-full rounded-l-sm' : 'rounded-r-sm'}
        `}
        style={{ left: pct(value) }}
        onPointerDown={(e) => {
          e.stopPropagation();
          e.currentTarget.setPointerCapture(e.pointerId);
          setDrag({ which, time: value });
        }}
        onPointerMove={(e) => drag?.which === which && setDrag({ which, time: fit(which, at(e)) })}
        onPointerUp={() => {
          if (drag?.which !== which) return;
          save(which, drag.time);
          setDrag(null);
        }}
        onPointerCancel={() => setDrag(null)}
        onKeyDown={onKeyDown}
      />
    );
  };

  // A field shows the saved time; typing a time and leaving it (or Enter) saves it.
  const field = (which: 'start' | 'end') => {
    const value = which === 'start' ? start : end;
    const commit = (input: HTMLInputElement) => {
      const seconds = parseTimestamp(input.value);
      if (seconds === null || Math.abs(seconds - value) < 0.5) input.value = time(value);
      else save(which, seconds);
    };
    return (
      <input
        // A new saved value starts the field afresh.
        key={value}
        aria-label={which === 'start' ? 'Start time' : 'End time'}
        defaultValue={time(value)}
        inputMode="numeric"
        className="w-14 rounded-md border border-hairline bg-transparent px-1.5 py-0.5 text-xs tabular-nums"
        onBlur={(e) => commit(e.currentTarget)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') commit(e.currentTarget);
        }}
      />
    );
  };

  const point = (which: 'start' | 'end') => (
    <span className="flex items-center gap-1">
      <span className="text-text-muted">{which === 'start' ? 'Start' : 'End'}</span>
      {field(which)}
      <button
        type="button"
        className={BUTTON}
        disabled={!playing}
        title={playing ? undefined : 'Play the track to set from where it is'}
        onClick={() => save(which, readPlayback().currentTime)}
      >
        Set to Now
      </button>
      <button
        type="button"
        className={BUTTON}
        onClick={() => hear(which === 'start' ? start - LEAD.start : end - LEAD.end)}
      >
        Hear
      </button>
    </span>
  );

  return (
    <div
      // Its presses are its own: the row doesn't drag from here.
      data-no-drag=""
      onKeyDown={(e) => {
        if (e.key === 'Escape') onClose();
      }}
    >
      {/* The bar spans the card, as the scrubber does (see EntryProgress); this keeps its room. */}
      <div className="mt-1.5 h-6">
        <div
          ref={barRef}
          className="absolute inset-x-card-x z-10 h-6 cursor-pointer touch-none"
          // A press on the bar moves the nearer handle there.
          onPointerDown={(e) => {
            const t = at(e);
            save(Math.abs(t - start) <= Math.abs(t - end) ? 'start' : 'end', t);
          }}
        >
          <div className="absolute inset-x-0 top-1/2 h-2 -translate-y-1/2 overflow-hidden rounded-full bg-hairline">
            <div
              className="absolute inset-y-0 bg-accent/40"
              style={{ left: pct(shownStart), width: pct(shownEnd - shownStart) }}
            />
            <OutsideRange duration={duration} start={shownStart} end={shownEnd} passive />
          </div>
          {playing && (
            <div
              ref={playheadRef}
              aria-hidden
              className="pointer-events-none absolute top-1/2 h-4 w-0.5 -translate-1/2 bg-text-primary"
            />
          )}
          {handle('start')}
          {handle('end')}
        </div>
      </div>
      <div className="relative z-10 mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
        {point('start')}
        {point('end')}
        <span className="text-text-muted tabular-nums">Plays {time(shownEnd - shownStart)}</span>
        <button type="button" className={`${BUTTON} ml-auto text-text-primary`} onClick={onClose}>
          Done
        </button>
      </div>
    </div>
  );
}
