import { describe, expect, it } from 'vitest';
import type { Source, Track } from '@/domain/types';
import type { ShowRow } from '@/ui/shows/rows';
import { showContext, songRowItem } from './items';

const track = (n: number, extra: Partial<Track> = {}): Track => ({
  id: `track_${n}`,
  sourceId: 'source_1',
  title: `Song ${n}`,
  slug: `song-${n}`,
  duration: 300 + n,
  mp3Url: `https://archive.org/${n}.mp3`,
  flacUrl: null,
  position: n,
  ...extra,
});

const source = {
  id: 'source_1',
  sets: [
    { id: 's1', index: 0, tracks: [track(1), track(2)] },
    { id: 's2', index: 1, tracks: [track(3)] },
  ],
} as unknown as Source;

const show = { id: 'show_1', date: '1977-05-08', venue: { name: 'Barton Hall' } };

describe('showContext', () => {
  it('lists a tape’s tracks in set order, keyed by track id, with a label', () => {
    const ctx = showContext({
      show,
      source,
      artistSlug: 'grateful-dead',
      artistName: 'Grateful Dead',
    });
    expect(ctx.label).toBe('Grateful Dead · 1977-05-08');
    expect(ctx.items.map((i) => i.trackId)).toEqual(['track_1', 'track_2', 'track_3']);
    expect(ctx.items[0]).toEqual({
      key: 'track_1',
      trackId: 'track_1',
      sourceId: 'source_1',
      showId: 'show_1',
      artistSlug: 'grateful-dead',
      artistName: 'Grateful Dead',
      date: '1977-05-08',
      trackSlug: 'song-1',
      title: 'Song 1',
      duration: 301,
      position: 1,
      venue: 'Barton Hall',
      mp3Url: 'https://archive.org/1.mp3',
    });
  });

  it('can take just some tracks (the single-track embed)', () => {
    const ctx = showContext({
      show,
      source,
      artistSlug: 'gd',
      artistName: 'GD',
      trackSlugs: ['song-3', 'song-1'],
    });
    expect(ctx.items.map((i) => i.trackId)).toEqual(['track_1', 'track_3']);
  });

  it('skips tracks without an mp3 file (nothing to play)', () => {
    const noFile = {
      ...source,
      sets: [{ id: 's1', index: 0, tracks: [track(1), track(2, { mp3Url: null })] }],
    } as unknown as Source;
    const ctx = showContext({ show, source: noFile, artistSlug: 'gd', artistName: 'GD' });
    expect(ctx.items.map((i) => i.trackId)).toEqual(['track_1']);
  });
});

describe('songRowItem', () => {
  it('builds an item from a song row’s performance, or null without a file', () => {
    const row = {
      showId: 'show_9',
      date: '1972-08-27',
      artistSlug: 'gd',
      artistName: 'Grateful Dead',
      venueName: 'Old Renaissance Faire Grounds',
      track: track(7, { title: 'Dark Star' }),
    } as unknown as ShowRow;
    expect(songRowItem(row)).toMatchObject({
      key: 'track_7',
      trackId: 'track_7',
      showId: 'show_9',
      title: 'Dark Star',
    });
    expect(songRowItem({ ...row, track: undefined })).toBeNull();
  });

  it('carries a playlist entry’s range, as the player can play it', () => {
    const row = {
      showId: 'show_9',
      date: '1972-08-27',
      artistSlug: 'gd',
      artistName: 'Grateful Dead',
      venueName: 'Old Renaissance Faire Grounds',
      queueKey: 'entry_1',
      track: track(7, { duration: 1800 }),
    } as unknown as ShowRow;
    expect(songRowItem({ ...row, start: 690, end: 1145 })).toMatchObject({ start: 690, end: 1145 });
    // An end past the file plays to its end; a range with nothing left plays it whole.
    const toEnd = songRowItem({ ...row, start: 690, end: 2000 });
    expect(toEnd).toMatchObject({ start: 690 });
    expect(toEnd).not.toHaveProperty('end');
    const empty = songRowItem({ ...row, start: 1900 });
    expect(empty).not.toHaveProperty('start');
    expect(empty).not.toHaveProperty('end');
  });
});
