// ---------------------------------------------------------------------------
// The engine: the one place that talks to gapless.
//
// The player machine holds the queue; the engine makes gapless match it.
// sync() is safe to repeat: gapless reconciles by key, so unchanged entries
// cost nothing and the playing one is never interrupted. When gapless moves
// on by itself (a track ends, the OS media keys skip), onAdvanced reports the
// new key so the machine can record it. The engine's own jumps don't echo.
//
// Nothing is downloaded until audio plays: gapless starts with preloading
// off (create it with preloadNumTracks: 0), and the engine turns preloading on
// at the first progress frame that is actually playing. So a page that loads
// paused (or a crawler that renders it) fetches no audio.
//
// An entry can be a clip of its file (a playlist entry's range). gapless
// times a clip from its start; everything else in the app uses times in the
// file. The engine converts both ways at this boundary: progress, positions
// and buffered spans go out as file times, and seeks and start times come in
// as file times. docs/playlist-ranges.md.

import type { Entry, QueueChange, TrackInfo, TrackMetadata, WebAudioLoadingState } from 'gapless';

export type EngineEntry = {
  key: string;
  url: string;
  metadata: TrackMetadata;
  /** Seconds into the file to play from and to (a clip); absent: its start and end. */
  start?: number;
  end?: number;
  /** The file's length, as the catalog has it: a clip with an `end` can't tell it. */
  duration?: number;
  /** Seconds to crossfade into this entry from the one before it; absent or 0: gapless. */
  crossfade?: number;
};

type Clip = { start: number; end?: number; duration?: number };

/** An error from gapless with any rebuilt key in its message (`<key>#r<n>`) back to the queue's. */
function withQueueKeys(error: Error): Error {
  const message = error.message.replace(/#r\d+(?=\s|\)|$)/g, '');
  if (message === error.message) return error;
  const copy = new Error(message, { cause: error });
  copy.name = error.name;
  return copy;
}

/** Whether two clips play the same part of their file (no clip is the whole file). */
const sameClip = (a: Clip | undefined, b: Clip | undefined) =>
  (a?.start ?? 0) === (b?.start ?? 0) && a?.end === b?.end;

export type LoadState = WebAudioLoadingState;

export type EngineCallbacks = {
  /** gapless made `key` current by itself. */
  onAdvanced(key: string): void;
  /** ~60 fps while playing, and once on pause. */
  onProgress(p: {
    key: string;
    currentTime: number;
    duration: number;
    isPaused: boolean;
    /** Seconds that can play without waiting on the network, as sorted [start, end] ranges. */
    buffered: Array<[number, number]>;
  }): void;
  /** Whether the queue is playing, whenever that changes. */
  onPlayingChange(playing: boolean): void;
  /** Web Audio load state per entry key, whenever any changes. */
  onStatus(statuses: Record<string, LoadState>): void;
  onError(error: Error): void;
  onPlayBlocked(): void;
};

/** The parts of gapless's Queue the engine uses (a fake in tests). */
export type QueueLike = {
  setEntries(
    entries: readonly Entry[],
    opts?: { startKey?: string; startTime?: number; play?: boolean }
  ): void;
  goto(key: string, opts?: { play?: boolean; startTime?: number }): void;
  onChange(listener: (change: QueueChange) => void): () => void;
  play(): void;
  pause(): void;
  next(): void;
  previous(): void;
  seek(time: number): void;
  setVolume(volume: number): void;
  resumeAudioContext(): Promise<void>;
  destroy(): void;
  readonly keys: string[];
  readonly currentKey: string | null;
  readonly isPlaying: boolean;
  /** Tracks gapless downloads ahead of the current one (0 = none). */
  preloadNumTracks: number;
  readonly tracks: readonly TrackInfo[];
};

type QueueFactory = (callbacks: {
  onProgress(info: TrackInfo): void;
  onError(error: Error): void;
  onPlayBlocked(): void;
}) => QueueLike;

type SyncInput = {
  entries: EngineEntry[];
  currentKey: string | null;
};

const STATUS_INTERVAL_MS = 250;

/** Tracks to preload ahead once audio is playing (gapless starts with none). */
export const PRELOAD_TRACKS_WHILE_PLAYING = 1;

export function createEngine(
  createQueue: QueueFactory,
  callbacks: EngineCallbacks,
  /** Tracks to preload ahead once playing; 0 never downloads ahead. */
  preloadWhilePlaying = PRELOAD_TRACKS_WHILE_PLAYING
) {
  let lastStatus = '';
  let lastStatusAt = 0;
  let playing = false;
  /** The clipped entries of the last sync, by key. */
  let clips = new Map<string, Clip>();
  /**
   * gapless can't change a playing entry's clip, so when one changes the engine
   * gives it a new key there (`<key>#r<n>`), and gapless builds it afresh. These
   * are the entries with such a key; everything the engine reports uses queue keys.
   */
  const rebuilt = new Map<string, string>();
  let rebuilds = 0;
  const toGapless = (key: string) => rebuilt.get(key) ?? key;
  const toQueue = (key: string) => key.replace(/#r\d+$/, '');
  const currentQueueKey = () => (queue.currentKey === null ? null : toQueue(queue.currentKey));
  /** Where in its file the current entry last was (a progress frame), to carry over a rebuild. */
  let position: { key: string; time: number } | null = null;

  /** A file time as a time into `key`'s clip, inside the clip. */
  const toClipTime = (key: string | null, time: number) => {
    const clip = key ? clips.get(key) : undefined;
    if (!clip) return time;
    const length = clip.end === undefined ? Number.POSITIVE_INFINITY : clip.end - clip.start;
    return Math.min(length, Math.max(0, time - clip.start));
  };

  /** A progress frame, in file times. */
  const toFileTimes = (info: TrackInfo) => {
    // Missing on a fake TrackInfo in tests.
    const buffered = info.buffered ?? [];
    const clip = clips.get(toQueue(info.key));
    if (!clip) return { currentTime: info.currentTime, duration: info.duration, buffered };
    const shift = ([from, to]: [number, number]): [number, number] => [
      from + clip.start,
      to + clip.start,
    ];
    return {
      currentTime: info.currentTime + clip.start,
      // A clip to the file's end knows the file's length; one with an end doesn't.
      duration: clip.end === undefined ? clip.start + info.duration : (clip.duration ?? Number.NaN),
      buffered: buffered.map(shift),
    };
  };

  const reportPlaying = () => {
    if (queue.isPlaying !== playing) {
      playing = queue.isPlaying;
      callbacks.onPlayingChange(playing);
    }
  };

  /** The current track's load state when progress last reported it. */
  let currentLoad: LoadState | undefined;
  const reportStatus = (force = false) => {
    const now = Date.now();
    if (!force && now - lastStatusAt < STATUS_INTERVAL_MS) return;
    lastStatusAt = now;
    const statuses: Record<string, LoadState> = {};
    for (const t of queue.tracks) statuses[toQueue(t.key)] = t.webAudioLoadingState;
    const serialized = JSON.stringify(statuses);
    if (serialized === lastStatus) return;
    lastStatus = serialized;
    callbacks.onStatus(statuses);
  };

  const queue = createQueue({
    onProgress(info) {
      if (!info.isPaused && queue.preloadNumTracks === 0) {
        queue.preloadNumTracks = preloadWhilePlaying;
      }
      const key = toQueue(info.key);
      const times = toFileTimes(info);
      position = { key, time: times.currentTime };
      callbacks.onProgress({ key, isPaused: info.isPaused, ...times });
      reportPlaying();
      // At once when the current track's state changes (its audio started:
      // the waiting spinner goes), otherwise at most every STATUS_INTERVAL_MS.
      const load = info.webAudioLoadingState;
      reportStatus(load !== currentLoad);
      currentLoad = load;
    },
    // An error names gapless's key in its message (a rebuilt entry's too): the queue's, as reported.
    onError: (e) => callbacks.onError(withQueueKeys(e)),
    onPlayBlocked: () => {
      reportPlaying();
      // gapless dropped the loads the attempt started: the tracks aren't loading.
      reportStatus(true);
      callbacks.onPlayBlocked();
    },
  });

  /** The entry the engine last put gapless on; anything else is gapless moving by itself. */
  let expected: string | null = null;
  /** Where to start an entry the first time it's current (a restored position). */
  let startAt: { key: string; time: number } | null = null;

  queue.onChange((change) => {
    const current = change.currentKey === null ? null : toQueue(change.currentKey);
    if (current && current !== expected) {
      expected = current;
      callbacks.onAdvanced(current);
    }
    reportStatus(true);
  });

  function sync({ entries: engineEntries, currentKey }: SyncInput): void {
    const before = clips;
    clips = new Map();
    for (const { key, start, end, duration } of engineEntries) {
      if (start !== undefined || end !== undefined)
        clips.set(key, { start: start ?? 0, end, duration });
    }
    // The playing entry's range changed (an edit while it plays): gapless can't
    // change a playing clip, so it gets a new key there and is built afresh,
    // carrying on from where it was in the file, inside its new range.
    const playingKey = currentQueueKey();
    const rebuild =
      playingKey !== null &&
      playingKey === currentKey &&
      engineEntries.some((e) => e.key === playingKey) &&
      !sameClip(before.get(playingKey), clips.get(playingKey));
    if (rebuild) rebuilt.set(playingKey, `${playingKey}#r${++rebuilds}`);
    for (const key of rebuilt.keys())
      if (!engineEntries.some((e) => e.key === key)) rebuilt.delete(key);
    const entries = engineEntries.map(({ start, end, duration, crossfade, ...entry }): Entry => ({
      ...entry,
      key: toGapless(entry.key),
      ...(start !== undefined && { start }),
      ...(end !== undefined && { end }),
      ...(crossfade && { crossfade }),
    }));
    if (rebuild) {
      const clip = clips.get(playingKey);
      const at =
        position?.key === playingKey ? position.time : (before.get(playingKey)?.start ?? 0);
      const past = clip?.end !== undefined && at >= clip.end;
      const play = queue.isPlaying;
      expected = playingKey;
      startAt = null;
      queue.setEntries(entries, {
        startKey: toGapless(playingKey),
        startTime: toClipTime(playingKey, at),
        play,
      });
      // Its new end is already behind it: on to the next entry.
      if (past) queue.next();
      reportPlaying();
      reportStatus(true);
      return;
    }
    if (currentKey === null) {
      // Nothing is current (the last entry was removed): stop. Given the list,
      // gapless would start its first entry, a track already played.
      startAt = null;
      expected = null;
      queue.setEntries([], { play: false });
      reportPlaying();
      reportStatus(true);
      return;
    }
    const startTime =
      startAt && startAt.key === currentKey ? toClipTime(currentKey, startAt.time) : undefined;
    startAt = null;
    const play = queue.isPlaying;
    expected = currentKey;
    const was = queue.currentKey;
    const survives = was !== null && entries.some((e) => e.key === was);
    const target = toGapless(currentKey);
    queue.setEntries(entries, { startKey: target, startTime, play });
    // setEntries keeps a surviving current entry, ignoring startTime: move it
    // if the queue moved, or start it at a pending start time.
    if (queue.currentKey !== target || (survives && startTime !== undefined)) {
      queue.goto(target, { play, startTime });
    }
    reportPlaying();
    reportStatus(true);
  }

  function play(): void {
    void queue.resumeAudioContext();
    queue.play();
    // The current track's load state first (LOADING until it has audio), so
    // the UI goes from Play to waiting, never through Pause.
    reportStatus(true);
    reportPlaying();
  }

  /**
   * Create and resume Web Audio ahead of the first play. Creating the
   * AudioContext blocks the main thread for 70–130 ms; done in the click that
   * plays, it delays the first request by that much. Call it from a user gesture.
   */
  function warmUp(): void {
    void queue.resumeAudioContext();
  }

  function pause(): void {
    queue.pause();
    reportPlaying();
  }

  return {
    sync,
    /**
     * Start `key` at `time` (into the file) at the next sync that makes it
     * current: a restored position, a timestamp link. A time outside a clip
     * starts it at the clip's nearer end.
     */
    startAt(key: string, time: number) {
      startAt = { key, time };
    },
    play,
    pause,
    warmUp,
    next: () => queue.next(),
    previous: () => queue.previous(),
    /** Seconds into the file; a clip's playing entry stays inside its clip. */
    seek: (time: number) => queue.seek(toClipTime(currentQueueKey(), time)),
    setVolume: (volume: number) => queue.setVolume(volume),
    get isPlaying() {
      return queue.isPlaying;
    },
    /** For debugging (window.relistenPlayer). */
    queue,
  };
}

export type Engine = ReturnType<typeof createEngine>;
