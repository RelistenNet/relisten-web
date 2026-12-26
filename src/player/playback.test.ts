import { describe, expect, it } from 'vitest';
import { initialPlayback, playbackTransition } from './playback';

describe('playback volume', () => {
  it('keeps zero (muted)', () => {
    expect(playbackTransition(initialPlayback, { type: 'VOLUME', volume: 0 }).volume).toBe(0);
  });

  it('clamps, and ignores non-numbers', () => {
    expect(playbackTransition(initialPlayback, { type: 'VOLUME', volume: 2 }).volume).toBe(1);
    const half = playbackTransition(initialPlayback, { type: 'VOLUME', volume: 0.5 });
    expect(playbackTransition(half, { type: 'VOLUME', volume: Number.NaN }).volume).toBe(0.5);
  });

  it('returns the same state when nothing changes (no re-render)', () => {
    const half = playbackTransition(initialPlayback, { type: 'VOLUME', volume: 0.5 });
    expect(playbackTransition(half, { type: 'VOLUME', volume: 0.5 })).toBe(half);
  });
});

describe('playback buffered ranges', () => {
  const progress = (key: string, currentTime: number, buffered: Array<[number, number]>) =>
    ({ type: 'PROGRESS', key, currentTime, duration: 300, buffered }) as const;

  it('keeps the same array while the ranges are unchanged', () => {
    const a = playbackTransition(initialPlayback, progress('a', 1, [[0, 10]]));
    const b = playbackTransition(a, progress('a', 2, [[0, 10]]));
    expect(b.buffered).toBe(a.buffered);
    expect(playbackTransition(b, progress('a', 2, [[0, 10]]))).toBe(b);
  });

  it('takes new ranges when they grow, or the entry changes', () => {
    const a = playbackTransition(initialPlayback, progress('a', 1, [[0, 10]]));
    expect(playbackTransition(a, progress('a', 1, [[0, 12]])).buffered).toEqual([[0, 12]]);
    const other = playbackTransition(a, progress('b', 0, [[0, 10]]));
    expect(other.buffered).not.toBe(a.buffered);
  });

  it('clears on a restored position', () => {
    const a = playbackTransition(initialPlayback, progress('a', 1, [[0, 10]]));
    expect(playbackTransition(a, { type: 'RESTORED', key: 'a', currentTime: 5 }).buffered).toEqual(
      []
    );
  });
});
