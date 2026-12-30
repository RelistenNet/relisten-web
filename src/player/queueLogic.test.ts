import { describe, expect, it } from 'vitest';
import { emptyQueue, type QueueContext, type QueueItem } from './queue/model';
import { initialPlayer, playerTransition, type PlayerEvent, type PlayerState } from './queueLogic';

const item = (key: string): QueueItem => ({
  key,
  trackId: key,
  sourceId: 'src',
  showId: 'show',
  artistSlug: 'gd',
  artistName: 'GD',
  date: '1977-05-08',
  trackSlug: key,
  title: key,
  mp3Url: `https://archive.org/${key}.mp3`,
});
const ctx = (...keys: string[]): QueueContext => ({ label: 'x', items: keys.map(item) });
const run = (...events: PlayerEvent[]): PlayerState =>
  events.reduce(playerTransition, initialPlayer);

const saved = { ...emptyQueue, context: ctx('s1', 's2'), current: null, cursor: null };

describe('playerTransition', () => {
  it('restores the saved queue on hydrate, and becomes ready', () => {
    const s = run({ type: 'HYDRATE', saved });
    expect(s).toEqual({ mode: 'ready', queue: saved });
  });

  it('keeps what the page started while booting, and drops the saved queue', () => {
    const s = run(
      { type: 'PLAY_CONTEXT', ctx: ctx('p1', 'p2'), startKey: 'p2' },
      { type: 'HYDRATE', saved }
    );
    expect(s.mode).toBe('ready');
    expect(s.queue.current?.key).toBe('p2');
    expect(s.queue.context?.items.map((i) => i.key)).toEqual(['p1', 'p2']);
  });

  it('restores the saved queue when the page started its current track (a reload)', () => {
    const s1 = item('s1');
    const playingS1 = { ...saved, current: { key: 's1', from: 'context' as const, item: s1 } };
    const s = run(
      { type: 'PLAY_CONTEXT', ctx: ctx('s1', 's2', 's3'), startKey: 's1' },
      { type: 'HYDRATE', saved: playingS1 }
    );
    expect(s.queue).toBe(playingS1);
  });

  it('keeps a playlist link over the same recording saved from another context', () => {
    const entry = { ...item('s1'), key: 'playlist_entry_a', entryId: 'playlist_entry_a' };
    const playingS1 = {
      ...saved,
      current: { key: 's1', from: 'context' as const, item: item('s1') },
    };
    const linked = { label: 'playlist', items: [entry] };
    const s = run(
      { type: 'PLAY_CONTEXT', ctx: linked, startKey: 'playlist_entry_a' },
      { type: 'HYDRATE', saved: playingS1 }
    );
    expect(s.queue.current?.key).toBe('playlist_entry_a');
    expect(s.queue.context?.label).toBe('playlist');

    // The same entry saved (a reload of the playlist's link) still restores.
    const savedEntry = {
      ...saved,
      context: linked,
      current: { key: 'playlist_entry_a', from: 'context' as const, item: entry },
    };
    const again = run(
      { type: 'PLAY_CONTEXT', ctx: linked, startKey: 'playlist_entry_a' },
      { type: 'HYDRATE', saved: savedEntry }
    );
    expect(again.queue).toBe(savedEntry);
  });

  it('hydrates once', () => {
    const s = run({ type: 'HYDRATE', saved: null }, { type: 'HYDRATE', saved });
    expect(s.queue).toBe(emptyQueue);
  });

  it('embeds never restore', () => {
    const s = run({ type: 'EMBED' }, { type: 'HYDRATE', saved });
    expect(s).toEqual({ mode: 'embed', queue: emptyQueue });
  });

  it('keeps its identity for an edit that changes nothing', () => {
    const s = run({ type: 'PLAY_CONTEXT', ctx: ctx('a', 'b'), startKey: 'a' });
    expect(playerTransition(s, { type: 'GOTO', key: 'a' })).toBe(s);
  });
});

describe('Next up events', () => {
  const qi = (key: string) => ({
    key,
    trackId: key,
    sourceId: 's',
    showId: 'sh',
    artistSlug: 'gd',
    artistName: 'GD',
    date: '1977-05-08',
    trackSlug: key,
    title: key,
    mp3Url: `${key}.mp3`,
  });

  it('are ignored in embeds', () => {
    const embed = playerTransition(initialPlayer, { type: 'EMBED' });
    expect(playerTransition(embed, { type: 'ADD_TO_QUEUE', items: [qi('a')] })).toBe(embed);
    expect(playerTransition(embed, { type: 'PLAY_NEXT', items: [qi('a')] })).toBe(embed);
  });

  it('edit Next up when ready', () => {
    let s = playerTransition(initialPlayer, { type: 'HYDRATE', saved: null });
    s = playerTransition(s, { type: 'ADD_TO_QUEUE', items: [qi('a'), qi('b')] });
    s = playerTransition(s, { type: 'MOVE', key: 'b', after: null });
    s = playerTransition(s, { type: 'REMOVE', key: 'b' });
    expect(s.queue.current?.key).toBe('a');
    expect(s.queue.upNext).toEqual([]);
  });
});

it('ignores unknown events instead of losing the state', () => {
  const s = playerTransition(initialPlayer, { type: 'HYDRATE', saved: null });
  expect(playerTransition(s, { type: 'SET_REPEAT', repeat: 'all' } as unknown as PlayerEvent)).toBe(
    s
  );
});
