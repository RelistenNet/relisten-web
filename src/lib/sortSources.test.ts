import { describe, expect, it } from 'vitest';
import { sortSources, type SortableSource } from './sortSources';

const tape = (id: string, over: Partial<SortableSource> = {}): SortableSource => ({
  id,
  isSoundboard: false,
  avgRatingWeighted: 0,
  duration: 10_000,
  ...over,
});
const order = (sources: SortableSource[]) => sortSources(sources).map((s) => s.id);

describe('sortSources', () => {
  it('puts complete tapes before partial ones, soundboard or not', () => {
    // GD 1977-05-01: a set-2 soundboard (34% of the show) led over complete tapes.
    expect(
      order([
        tape('set2-sbd', { isSoundboard: true, duration: 3_400 }),
        tape('full-aud', { duration: 10_000 }),
      ])
    ).toEqual(['full-aud', 'set2-sbd']);
  });

  it('keeps the newest upload from beating a complete tape with a partial one', () => {
    // Phish 1997-02-26: a newer FM fragment (25%) outranked by etree id.
    expect(
      order([
        tape('phish1997.022402.fm.flac', { duration: 2_500 }),
        tape('phish1997.011111.aud.flac', { duration: 9_200 }),
      ])
    ).toEqual(['phish1997.011111.aud.flac', 'phish1997.022402.fm.flac']);
  });

  it('counts tapes within 75% of the longest as complete, keeping the usual order among them', () => {
    expect(
      order([
        tape('aud', { duration: 10_000, avgRatingWeighted: 9 }),
        tape('sbd', { isSoundboard: true, duration: 8_000 }),
      ])
    ).toEqual(['sbd', 'aud']);
  });

  it('orders partial tapes among themselves as before', () => {
    expect(
      order([
        tape('full', { duration: 10_000 }),
        tape('p-aud', { duration: 3_000, avgRatingWeighted: 9 }),
        tape('p-sbd', { isSoundboard: true, duration: 2_000 }),
      ])
    ).toEqual(['full', 'p-sbd', 'p-aud']);
  });

  it('treats every tape as complete when none has a length', () => {
    expect(
      order([tape('aud', { duration: 0 }), tape('sbd', { isSoundboard: true, duration: 0 })])
    ).toEqual(['sbd', 'aud']);
  });
});
