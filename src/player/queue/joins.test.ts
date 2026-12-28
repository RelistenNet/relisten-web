import { describe, expect, it } from 'vitest';
import { crossfades, DEFAULT_CROSSFADE, isSeamless } from './joins';
import type { QueueItem } from './model';

/** A track of a tape: `${source}:${position}` is its track id. */
const track = (
  key: string,
  source: string,
  position: number,
  range: { start?: number; end?: number } = {}
): QueueItem => ({
  key,
  trackId: `${source}:${position}`,
  sourceId: source,
  position,
  duration: 1200,
  showId: source,
  artistSlug: 'phish',
  artistName: 'Phish',
  date: '1997-12-06',
  trackSlug: key,
  title: key,
  mp3Url: `https://example.com/${key}.mp3`,
  ...range,
});

describe('isSeamless', () => {
  it('joins the next track of the same tape, untrimmed at the join', () => {
    expect(isSeamless(track('a', 'tahoe', 3), track('b', 'tahoe', 4))).toBe(true);
    // Trimmed at the far ends only: still seamless (a jam across a track split).
    expect(
      isSeamless(track('a', 'tahoe', 3, { start: 600 }), track('b', 'tahoe', 4, { end: 190 }))
    ).toBe(true);
  });

  it('is not seamless when either side is trimmed at the join', () => {
    expect(isSeamless(track('a', 'tahoe', 3, { end: 900 }), track('b', 'tahoe', 4))).toBe(false);
    expect(isSeamless(track('a', 'tahoe', 3), track('b', 'tahoe', 4, { start: 10 }))).toBe(false);
  });

  it('is not seamless across tapes, or out of order', () => {
    expect(isSeamless(track('a', 'tahoe', 3), track('b', 'denver', 4))).toBe(false);
    expect(isSeamless(track('a', 'tahoe', 3), track('b', 'tahoe', 5))).toBe(false);
    expect(isSeamless(track('a', 'tahoe', 4), track('b', 'tahoe', 3))).toBe(false);
  });

  it('joins the same track where the ends meet (a seam), not a skip or a replay', () => {
    const a = track('a', 'tahoe', 3, { end: 252 });
    expect(isSeamless(a, track('b', 'tahoe', 3, { start: 252, end: 690 }))).toBe(true);
    expect(isSeamless(a, track('b', 'tahoe', 3, { start: 720 }))).toBe(false);
    expect(isSeamless(a, track('b', 'tahoe', 3, { start: 240 }))).toBe(false);
  });

  it('never joins a whole track to itself', () => {
    expect(isSeamless(track('a', 'tahoe', 3), track('b', 'tahoe', 3))).toBe(false);
  });
});

describe('crossfades', () => {
  const tweezer = track('tweezer', 'tahoe', 3, { start: 690, end: 1145 });
  const ghost = track('ghost', 'denver', 7);

  it("fades every join that isn't seamless in a playlist, by its fade", () => {
    const list = [
      track('a', 'tahoe', 1),
      track('b', 'tahoe', 2),
      track('c', 'denver', 7),
      track('d', 'denver', 8),
    ];
    expect(crossfades(list, { items: list, crossfade: 6 })).toEqual([0, 0, 6, 0]);
  });

  it('fades nothing in a playlist whose fade is off', () => {
    const list = [tweezer, ghost];
    expect(crossfades(list, { items: list, crossfade: 0 })).toEqual([0, 0]);
  });

  it('outside a playlist, fades only joins trimmed on either side', () => {
    const show = [track('a', 'tahoe', 1), track('b', 'tahoe', 2)];
    // Play Next of a whole track from another show cuts, as before; a clip fades.
    expect(crossfades([...show, ghost], { items: show })).toEqual([0, 0, 0]);
    expect(crossfades([...show, tweezer, ghost], { items: show })).toEqual([
      0,
      0,
      DEFAULT_CROSSFADE,
      DEFAULT_CROSSFADE,
    ]);
  });

  it("uses the default for a join between the playlist and an entry that isn't in it", () => {
    const playlist = [tweezer];
    expect(crossfades([tweezer, ghost], { items: playlist, crossfade: 8 })).toEqual([
      0,
      DEFAULT_CROSSFADE,
    ]);
  });

  it('plays chapters seamlessly and fades a skip', () => {
    const list = [
      track('one', 'tahoe', 3, { end: 180 }),
      track('two', 'tahoe', 3, { start: 180, end: 252 }),
      track('three', 'tahoe', 3, { start: 720 }),
    ];
    expect(crossfades(list, { items: list, crossfade: 4 })).toEqual([0, 0, 4]);
  });

  it('takes at most half of the shorter clip', () => {
    const list = [track('a', 'tahoe', 3, { start: 100, end: 106 }), ghost];
    expect(crossfades(list, { items: list, crossfade: 8 })).toEqual([0, 3]);
  });

  it('follows the play order it is given', () => {
    const a = track('a', 'tahoe', 1);
    const b = track('b', 'tahoe', 2);
    expect(crossfades([a, b], { items: [a, b], crossfade: 4 })).toEqual([0, 0]);
    expect(crossfades([b, a], { items: [a, b], crossfade: 4 })).toEqual([0, 4]);
  });

  it('fades only the playlist’s own entries by its fade, not what Add to Queue put with them', () => {
    const own = (key: string, range = {}) => ({ ...track(key, 'tahoe', 3, range), entryId: key });
    const a = own('a', { end: 600 });
    const b = own('b', { start: 700 });
    // Appended to the playlist's context, a clip from elsewhere: not one of its entries.
    const extra = track('extra', 'denver', 7, { start: 60 });
    const ctx = { items: [a, b, extra], crossfade: 0, entryIds: ['a', 'b'] };
    expect(crossfades([a, b, extra], ctx)).toEqual([0, 0, DEFAULT_CROSSFADE]);
  });
});
