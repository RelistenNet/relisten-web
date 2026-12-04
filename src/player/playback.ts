// ---------------------------------------------------------------------------
// Playback: what changes while a track plays, kept apart from the queue.
//
// Position changes ~60 times a second; only the scrubber and the time display
// subscribe to it. Playing/paused and the per-entry load states change rarely,
// so selectors on them re-render only when they change. The queue machine,
// and every selector on it, never sees a progress frame.
// ---------------------------------------------------------------------------

import { fromTransition } from 'xstate';
import type { LoadState } from './engine';

export type PlaybackState = {
  /** The entry the position belongs to. */
  key: string | null;
  currentTime: number;
  /** Seconds; NaN until the file's length is known. */
  duration: number;
  /**
   * What of the entry can play without waiting on the network: sorted [start, end]
   * ranges in seconds. The same array until the ranges change, so a painter can
   * skip frames by reference.
   */
  buffered: Array<[number, number]>;
  playing: boolean;
  /** 0–1. The one copy: the engine and the player bar both follow it. */
  volume: number;
  /** Web Audio load state per entry key ('LOADED' means gapless-ready). */
  statuses: Record<string, LoadState>;
};

type PlaybackEvent =
  | {
      type: 'PROGRESS';
      key: string;
      currentTime: number;
      duration: number;
      buffered?: Array<[number, number]>;
    }
  | { type: 'PLAYING'; playing: boolean }
  | { type: 'VOLUME'; volume: number }
  | { type: 'STATUS'; statuses: Record<string, LoadState> }
  /** A restored position, shown before the entry can play. */
  | { type: 'RESTORED'; key: string; currentTime: number; duration?: number };

export const initialPlayback: PlaybackState = {
  key: null,
  currentTime: 0,
  duration: Number.NaN,
  buffered: [],
  playing: false,
  volume: 1,
  statuses: {},
};

export function playbackTransition(state: PlaybackState, event: PlaybackEvent): PlaybackState {
  switch (event.type) {
    case 'PROGRESS': {
      // Keep a known length when a frame reports NaN (HTML5 before metadata).
      const duration = Number.isFinite(event.duration)
        ? event.duration
        : event.key === state.key
          ? state.duration
          : Number.NaN;
      const incoming = event.buffered ?? [];
      const buffered =
        event.key === state.key && sameRanges(incoming, state.buffered) ? state.buffered : incoming;
      if (
        event.key === state.key &&
        event.currentTime === state.currentTime &&
        Object.is(duration, state.duration) &&
        buffered === state.buffered
      )
        return state;
      return { ...state, key: event.key, currentTime: event.currentTime, duration, buffered };
    }
    case 'PLAYING':
      return event.playing === state.playing ? state : { ...state, playing: event.playing };
    case 'VOLUME': {
      const volume = Number.isFinite(event.volume)
        ? Math.max(0, Math.min(1, event.volume))
        : state.volume;
      return volume === state.volume ? state : { ...state, volume };
    }
    case 'STATUS':
      return { ...state, statuses: event.statuses };
    case 'RESTORED':
      return {
        ...state,
        key: event.key,
        currentTime: event.currentTime,
        duration: event.duration ?? Number.NaN,
        buffered: [],
      };
  }
}

function sameRanges(a: Array<[number, number]>, b: Array<[number, number]>): boolean {
  return a.length === b.length && a.every(([s, e], i) => s === b[i][0] && e === b[i][1]);
}

export const playbackLogic = fromTransition(playbackTransition, initialPlayback);
