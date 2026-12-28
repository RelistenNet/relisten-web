import { describe, expect, it, vi } from 'vitest';
import type { Entry, QueueChange, RepeatMode, TrackInfo } from 'gapless';
import {
  createEngine,
  PRELOAD_TRACKS_WHILE_PLAYING,
  type EngineCallbacks,
  type EngineEntry,
  type QueueLike,
} from './engine';

/**
 * A stand-in for gapless's Queue with the behaviour the engine relies on:
 * setEntries reconciles by key (a surviving current entry stays put, and isn't
 * restarted), change events arrive in a microtask, and next() moves on by itself.
 */
function fakeQueue() {
  let entries: Entry[] = [];
  let current: string | null = null;
  let playing = false;
  const listeners = new Set<(c: QueueChange) => void>();
  const statuses = new Map<string, TrackInfo['webAudioLoadingState']>();
  let pending = false;
  const repeat: RepeatMode = 'off';
  let preload = 0;
  const emit = () => {
    if (pending) return;
    pending = true;
    queueMicrotask(() => {
      pending = false;
      const change = { keys: entries.map((e) => e.key), currentKey: current, repeat };
      listeners.forEach((l) => l(change));
    });
  };
  const restarts: string[] = [];
  const q: QueueLike & { restarts: string[]; statuses: typeof statuses; endTrack(): void } = {
    restarts,
    statuses,
    setEntries(next, opts = {}) {
      entries = [...next];
      if (!current || !entries.some((e) => e.key === current)) {
        current =
          opts.startKey && entries.some((e) => e.key === opts.startKey)
            ? opts.startKey
            : (entries[0]?.key ?? null);
        if (current) restarts.push(current);
        playing = !!current && (opts.play ?? playing);
      }
      emit();
    },
    goto(key, opts = {}) {
      current = key;
      restarts.push(key);
      playing = opts.play ?? false;
      emit();
    },
    onChange(l) {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    play: () => {
      if (current) playing = true;
    },
    pause: () => {
      playing = false;
    },
    next() {
      const i = entries.findIndex((e) => e.key === current);
      if (entries[i + 1]) {
        current = entries[i + 1].key;
        emit();
      }
    },
    endTrack() {
      this.next();
    },
    previous: () => {},
    seek: () => {},
    setVolume: () => {},
    resumeAudioContext: async () => {},
    destroy: () => {},
    get keys() {
      return entries.map((e) => e.key);
    },
    get currentKey() {
      return current;
    },
    get isPlaying() {
      return playing;
    },
    get preloadNumTracks() {
      return preload;
    },
    set preloadNumTracks(n: number) {
      preload = n;
    },
    get tracks() {
      return entries.map(
        (e) => ({ key: e.key, webAudioLoadingState: statuses.get(e.key) ?? 'NONE' }) as TrackInfo
      );
    },
  };
  return q;
}

function setup() {
  const q = fakeQueue();
  const cb = {
    onAdvanced: vi.fn(),
    onProgress: vi.fn(),
    onPlayingChange: vi.fn(),
    onStatus: vi.fn(),
    onError: vi.fn(),
    onPlayBlocked: vi.fn(),
  } satisfies EngineCallbacks;
  let gaplessCallbacks!: Parameters<Parameters<typeof createEngine>[0]>[0];
  const engine = createEngine((c) => {
    gaplessCallbacks = c;
    return q;
  }, cb);
  /** A progress frame from gapless. */
  const progress = (key: string, isPaused: boolean, currentTime = 1, more?: Partial<TrackInfo>) =>
    gaplessCallbacks.onProgress({ key, isPaused, currentTime, duration: 30, ...more } as TrackInfo);
  /** An error from gapless. */
  const fail = (error: Error) => gaplessCallbacks.onError(error);
  return { q, cb, engine, progress, fail };
}

const entry = (key: string, url = `${key}.mp3`): EngineEntry => ({
  key,
  url,
  metadata: {},
});
const tick = () => new Promise<void>((r) => queueMicrotask(r));

describe('engine.sync', () => {
  it('puts the entries in gapless and starts at the current one', () => {
    const { q, engine } = setup();
    engine.sync({ entries: ['a', 'b', 'c'].map((k) => entry(k)), currentKey: 'b' });
    expect(q.keys).toEqual(['a', 'b', 'c']);
    expect(q.currentKey).toBe('b');
  });

  it('is a no-op for the playing entry when it runs again', async () => {
    const { q, engine } = setup();
    const input = {
      entries: ['a', 'b'].map((k) => entry(k)),
      currentKey: 'a',
    };
    engine.sync(input);
    engine.play();
    engine.sync({ ...input, entries: [...input.entries, entry('n1')] });
    engine.sync(input);
    expect(q.restarts).toEqual(['a']);
    expect(q.isPlaying).toBe(true);
  });

  it('jumps when the state moves the current entry, keeping play state', () => {
    const { q, engine } = setup();
    const entries = ['a', 'b', 'c'].map((k) => entry(k));
    engine.sync({ entries, currentKey: 'a' });
    engine.play();
    engine.sync({ entries, currentKey: 'c' });
    expect(q.currentKey).toBe('c');
    expect(q.isPlaying).toBe(true);
  });

  it('starts a restored entry at its saved position, once', () => {
    const { q, engine } = setup();
    const goto = vi.spyOn(q, 'setEntries');
    engine.startAt('b', 42);
    engine.sync({ entries: [entry('a'), entry('b')], currentKey: 'b' });
    expect(goto.mock.calls[0][1]).toMatchObject({ startKey: 'b', startTime: 42 });
    engine.sync({ entries: [entry('a'), entry('b'), entry('c')], currentKey: 'b' });
    expect(goto.mock.calls[1][1]?.startTime).toBeUndefined();
  });

  it('starts a surviving current entry at a pending start time (a reload of its track page)', () => {
    const { q, engine } = setup();
    engine.sync({ entries: [entry('a'), entry('b')], currentKey: 'b' });
    const goto = vi.spyOn(q, 'goto');
    engine.startAt('b', 42);
    engine.sync({ entries: [entry('a'), entry('b'), entry('c')], currentKey: 'b' });
    expect(goto).toHaveBeenCalledWith('b', expect.objectContaining({ startTime: 42 }));
  });

  it('stops when nothing is current, instead of restarting a played entry', async () => {
    const { q, cb, engine } = setup();
    engine.sync({ entries: [entry('a'), entry('b')], currentKey: 'b' });
    engine.play();
    // The last entry was removed; a stays as history.
    engine.sync({ entries: [entry('a')], currentKey: null });
    await tick();
    expect(q.currentKey).toBeNull();
    expect(q.isPlaying).toBe(false);
    expect(cb.onAdvanced).not.toHaveBeenCalled();
    expect(cb.onPlayingChange).toHaveBeenLastCalledWith(false);
  });
});

describe('engine → queue', () => {
  it('reports when gapless moves on by itself', async () => {
    const { q, cb, engine } = setup();
    engine.sync({ entries: ['a', 'b'].map((k) => entry(k)), currentKey: 'a' });
    await tick();
    expect(cb.onAdvanced).not.toHaveBeenCalled();
    q.endTrack();
    await tick();
    expect(cb.onAdvanced).toHaveBeenCalledWith('b');
  });

  it("doesn't echo its own jumps", async () => {
    const { cb, engine } = setup();
    const entries = ['a', 'b', 'c'].map((k) => entry(k));
    engine.sync({ entries, currentKey: 'a' });
    engine.sync({ entries, currentKey: 'c' });
    await tick();
    expect(cb.onAdvanced).not.toHaveBeenCalled();
  });

  it('a click in the same tick as a track ending wins', async () => {
    const { q, cb, engine } = setup();
    const entries = ['a', 'b', 'c'].map((k) => entry(k));
    engine.sync({ entries, currentKey: 'a' });
    await tick();
    q.endTrack(); // gapless moves to b; its change event is still pending
    engine.sync({ entries, currentKey: 'c' }); // the click
    await tick();
    expect(q.currentKey).toBe('c');
    expect(cb.onAdvanced).not.toHaveBeenCalled();
  });

  it('reports load states only when they change', async () => {
    const { q, cb, engine } = setup();
    engine.sync({ entries: ['a', 'b'].map((k) => entry(k)), currentKey: 'a' });
    expect(cb.onStatus).toHaveBeenLastCalledWith({ a: 'NONE', b: 'NONE' });
    const calls = cb.onStatus.mock.calls.length;
    await tick();
    expect(cb.onStatus.mock.calls.length).toBe(calls); // the change event, same statuses
    q.statuses.set('b', 'LOADED');
    q.endTrack();
    await tick();
    expect(cb.onStatus).toHaveBeenLastCalledWith({ a: 'NONE', b: 'LOADED' });
  });

  it('reports playing changes', () => {
    const { cb, engine } = setup();
    engine.sync({ entries: [entry('a')], currentKey: 'a' });
    engine.play();
    engine.pause();
    expect(cb.onPlayingChange.mock.calls.map((c) => c[0])).toEqual([true, false]);
  });
});

describe('no audio until playback starts', () => {
  it('keeps preloading off until a progress frame is actually playing', () => {
    const { q, engine, progress } = setup();
    engine.sync({ entries: ['a', 'b', 'c'].map((k) => entry(k)), currentKey: 'a' });
    expect(q.preloadNumTracks).toBe(0);
    progress('a', true); // a paused frame (a restored position, a seek while paused)
    expect(q.preloadNumTracks).toBe(0);
    progress('a', false);
    expect(q.preloadNumTracks).toBe(PRELOAD_TRACKS_WHILE_PLAYING);
  });

  it("doesn't override a preload count set later", () => {
    const { q, progress } = setup();
    progress('a', false);
    q.preloadNumTracks = 5;
    progress('a', false);
    expect(q.preloadNumTracks).toBe(5);
  });
});

describe('engine clips (a playlist entry’s range)', () => {
  /** Tweezer from 11:30 to 19:05 of a 24:10 file. */
  const clip = (key = 'tweezer'): EngineEntry => ({
    ...entry(key),
    start: 690,
    end: 1145,
    duration: 1450,
  });

  it('gives gapless the range and the fade, and nothing for a whole track', () => {
    const { q, engine } = setup();
    const setEntries = vi.spyOn(q, 'setEntries');
    engine.sync({ entries: [entry('a'), { ...clip(), crossfade: 4 }], currentKey: 'a' });
    expect(setEntries.mock.calls[0][0]).toEqual([
      { key: 'a', url: 'a.mp3', metadata: {} },
      { key: 'tweezer', url: 'tweezer.mp3', metadata: {}, start: 690, end: 1145, crossfade: 4 },
    ]);
  });

  it('reports a clip’s progress in file times, with the file’s length', () => {
    const { cb, engine, progress } = setup();
    engine.sync({ entries: [clip()], currentKey: 'tweezer' });
    progress('tweezer', false, 10);
    expect(cb.onProgress).toHaveBeenLastCalledWith(
      expect.objectContaining({ currentTime: 700, duration: 1450 })
    );
  });

  it('shifts buffered spans into the file', () => {
    const { cb, engine, progress } = setup();
    engine.sync({ entries: [clip()], currentKey: 'tweezer' });
    progress('tweezer', false, 0, { buffered: [[0, 60]] });
    expect(cb.onProgress).toHaveBeenLastCalledWith(
      expect.objectContaining({ buffered: [[690, 750]] })
    );
  });

  it('a clip to the file’s end knows the file’s length without the catalog', () => {
    const { cb, engine, progress } = setup();
    engine.sync({ entries: [{ ...entry('t'), start: 600 }], currentKey: 't' });
    progress('t', false, 5); // gapless's duration: 30 (the clip)
    expect(cb.onProgress).toHaveBeenLastCalledWith(
      expect.objectContaining({ currentTime: 605, duration: 630 })
    );
  });

  it('seeks in file times, kept inside the clip', () => {
    const { q, engine } = setup();
    const seek = vi.spyOn(q, 'seek');
    engine.sync({ entries: [clip()], currentKey: 'tweezer' });
    engine.seek(700);
    engine.seek(100);
    engine.seek(1400);
    expect(seek.mock.calls.map(([t]) => t)).toEqual([10, 0, 455]);
  });

  it('starts a clip at a file time (a timestamp link), inside the clip', () => {
    const { q, engine } = setup();
    const setEntries = vi.spyOn(q, 'setEntries');
    engine.startAt('tweezer', 702);
    engine.sync({ entries: [clip()], currentKey: 'tweezer' });
    expect(setEntries.mock.calls[0][1]).toMatchObject({ startTime: 12 });
  });

  it('rebuilds the playing entry when its range changes, from where it was in the file', () => {
    const { q, cb, engine, progress } = setup();
    engine.sync({ entries: [clip(), entry('b')], currentKey: 'tweezer' });
    progress('tweezer', false, 100); // 13:10 into the file
    const setEntries = vi.spyOn(q, 'setEntries');
    // Trimmed to start at 12:00 while it plays.
    engine.sync({ entries: [{ ...clip(), start: 720 }, entry('b')], currentKey: 'tweezer' });
    const [sent, opts] = setEntries.mock.calls[0];
    const rebuiltKey = sent[0].key;
    expect(rebuiltKey).not.toBe('tweezer');
    expect(sent[0]).toMatchObject({ start: 720, end: 1145 });
    // On from 13:10: 70 s into the new clip.
    expect(opts).toMatchObject({ startKey: rebuiltKey, startTime: 70 });
    // gapless reports the new key; everything outside the engine sees the entry's.
    progress(rebuiltKey, false, 70);
    expect(cb.onProgress).toHaveBeenLastCalledWith(
      expect.objectContaining({ key: 'tweezer', currentTime: 790 })
    );
  });

  it('reports a rebuilt entry’s errors under its queue key', () => {
    const { q, cb, engine, progress, fail } = setup();
    engine.sync({ entries: [clip()], currentKey: 'tweezer' });
    progress('tweezer', false, 100);
    const setEntries = vi.spyOn(q, 'setEntries');
    engine.sync({ entries: [{ ...clip(), start: 720 }], currentKey: 'tweezer' });
    const rebuiltKey = setEntries.mock.calls[0][0][0].key;
    fail(new Error(`HTML5 audio error on track ${rebuiltKey} (code 4)`));
    expect(cb.onError).toHaveBeenLastCalledWith(
      expect.objectContaining({ message: 'HTML5 audio error on track tweezer (code 4)' })
    );
  });

  it('moves on when the playing entry’s new end is already behind it', () => {
    const { q, engine, progress } = setup();
    engine.sync({ entries: [clip(), entry('b')], currentKey: 'tweezer' });
    progress('tweezer', false, 300); // 16:30
    const next = vi.spyOn(q, 'next');
    engine.sync({ entries: [{ ...clip(), end: 900 }, entry('b')], currentKey: 'tweezer' });
    expect(next).toHaveBeenCalled();
  });

  it('leaves the playing entry alone when another entry’s range changes', () => {
    const { q, engine } = setup();
    engine.sync({ entries: [clip(), clip('later')], currentKey: 'tweezer' });
    const setEntries = vi.spyOn(q, 'setEntries');
    engine.sync({ entries: [clip(), { ...clip('later'), start: 100 }], currentKey: 'tweezer' });
    expect(setEntries.mock.calls[0][0].map((e) => e.key)).toEqual(['tweezer', 'later']);
    expect(setEntries.mock.calls[0][1]?.startTime).toBeUndefined();
  });
});
