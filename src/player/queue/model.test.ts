import { describe, expect, it } from 'vitest';
import {
  addToQueue,
  advanceTo,
  compose,
  emptyQueue,
  move,
  nextUpKey,
  playContext,
  playNext,
  playlistCredit,
  playingFromContext,
  remove,
  queueView,
  refreshPlaylist,
  type QueueContext,
  type QueueItem,
  type QueueState,
} from './model';

const item = (key: string): QueueItem => ({
  key,
  trackId: key,
  sourceId: 'src',
  showId: 'show',
  artistSlug: 'grateful-dead',
  artistName: 'Grateful Dead',
  date: '1977-05-08',
  trackSlug: key,
  title: key,
  mp3Url: `https://archive.org/${key}.mp3`,
});

/** A context of c1…cn. */
const ctx = (n: number, prefix = 'c'): QueueContext => ({
  label: 'Grateful Dead · 1977-05-08',
  items: Array.from({ length: n }, (_, i) => item(`${prefix}${i + 1}`)),
});

const contextKeys = (s: QueueState) => s.context?.items.map((i) => i.key);
const composed = (s: QueueState) => compose(s).map((i) => i.key);

/** Playing c2 of a 4-track context. */
const playing = () => playContext(emptyQueue, ctx(4), 'c2');

/** Next up isn't built by any command yet (the queue panel adds it); set it directly. */
const withUpNext = (s: QueueState, ...keys: string[]): QueueState => ({
  ...s,
  upNext: keys.map(item),
});

describe('compose', () => {
  it('is the context in order, with history before the current entry', () => {
    expect(composed(playing())).toEqual(['c1', 'c2', 'c3', 'c4']);
  });

  it('puts Next up right after a current context entry', () => {
    expect(composed(withUpNext(playing(), 'n1', 'n2'))).toEqual([
      'c1',
      'c2',
      'n1',
      'n2',
      'c3',
      'c4',
    ]);
  });

  it('puts a current Next up entry after the cursor, then the rest of Next up', () => {
    const s = advanceTo(withUpNext(playing(), 'n1', 'n2'), 'n1');
    expect(composed(s)).toEqual(['c1', 'c2', 'n1', 'n2', 'c3', 'c4']);
    expect(s.cursor).toBe('c2');
  });

  it('is empty for an empty queue', () => {
    expect(compose(emptyQueue)).toEqual([]);
  });
});

describe('playContext', () => {
  it('starts at the start key, or the first item if it is missing', () => {
    expect(playing().current?.key).toBe('c2');
    expect(playContext(emptyQueue, ctx(3), 'nope').current?.key).toBe('c1');
  });

  it('replaces the context and keeps Next up', () => {
    const s = playContext(withUpNext(playing(), 'n1'), ctx(2, 'd'), 'd1');
    expect(composed(s)).toEqual(['d1', 'n1', 'd2']);
    expect(s.cursor).toBe('d1');
  });

  it('playing the same context again from the current entry changes nothing gapless sees', () => {
    const s = playing();
    const again = playContext(s, ctx(4), 'c2');
    expect(composed(again)).toEqual(composed(s));
    expect(again.current).toEqual(s.current);
  });

  it('drops duplicate keys, and keys already in Next up', () => {
    const dupes = {
      label: 'x',
      items: [item('a'), item('b'), item('a'), item('n1')],
    };
    const s = playContext(withUpNext(emptyQueue, 'n1'), dupes, 'a');
    expect(composed(s)).toEqual(['a', 'n1', 'b']);
  });

  it('starts at an entry that was moved into Next up, taking it out of Next up', () => {
    let s = playNext(playContext(emptyQueue, ctx(4), 'c1'), [item('b')]);
    s = playNext(s, [item('a')]);
    s = move(s, 'c3', 'a'); // c3 dropped between two Next up entries
    const p = playContext(s, ctx(4), 'c3');
    expect(p.current?.key).toBe('c3');
    expect(p.upNext.map((i) => i.key)).toEqual(['a', 'b']);
    expect(contextKeys(p)).toEqual(['c1', 'c2', 'c3', 'c4']);
  });

  it('an empty context clears the cursor and leaves the current entry', () => {
    const s = playContext(playing(), { label: 'x', items: [] }, 'c1');
    expect(s.cursor).toBeNull();
    expect(s.current?.key).toBe('c2');
  });
});

describe('advanceTo', () => {
  it('moves to a context entry and moves the cursor', () => {
    const s = advanceTo(playing(), 'c4');
    expect(s.current).toMatchObject({ key: 'c4', from: 'context' });
    expect(s.cursor).toBe('c4');
  });

  it('drops a played Next up entry, and the ones before a jumped-to entry', () => {
    let s = advanceTo(withUpNext(playing(), 'n1', 'n2', 'n3'), 'n2');
    expect(s.upNext.map((i) => i.key)).toEqual(['n3']);
    s = advanceTo(s, 'c3');
    expect(composed(s)).toEqual(['c1', 'c2', 'c3', 'n3', 'c4']);
  });

  it('ignores an unknown key and the current key', () => {
    const s = playing();
    expect(advanceTo(s, 'nope')).toBe(s);
    expect(advanceTo(s, 'c2')).toBe(s);
  });
});

describe('Next up', () => {
  /** A Next up entry for a context track: its own key, same track. */
  const next = (trackId: string, id = '1'): QueueItem => ({
    ...item(trackId),
    key: nextUpKey(trackId, id),
  });
  const upNextKeys = (s: QueueState) => s.upNext.map((i) => i.key);

  it('Play next goes right after the current entry, Add to queue to the end of the queue', () => {
    let s = addToQueue(playing(), [item('a')]);
    s = playNext(s, [item('b')]);
    s = addToQueue(s, [item('c')]);
    expect(composed(s)).toEqual(['c1', 'c2', 'b', 'c3', 'c4', 'a', 'c']);
  });

  it('Add to queue with no context goes to the end of Next up', () => {
    let s = addToQueue(emptyQueue, [item('a')]);
    s = addToQueue(s, [item('b')]);
    expect(s.current?.key).toBe('a');
    expect(upNextKeys(s)).toEqual(['b']);
  });

  it('a track already in the context can be queued (its own key)', () => {
    const s = playNext(playing(), [next('c4')]);
    expect(composed(s)).toEqual(['c1', 'c2', 'next:c4:1', 'c3', 'c4']);
  });

  it('skips keys already in the queue', () => {
    const s = addToQueue(playing(), [item('c3'), item('a'), item('a')]);
    expect(composed(s)).toEqual(['c1', 'c2', 'c3', 'c4', 'a']);
    expect(addToQueue(s, [item('a')])).toBe(s);
  });

  it('with nothing playing, the first item becomes current', () => {
    const s = addToQueue(emptyQueue, [item('a'), item('b')]);
    expect(s.current).toMatchObject({ key: 'a', from: 'upNext' });
    expect(composed(s)).toEqual(['a', 'b']);
  });

  // The panel lists playing() + [a, b] as c1 | c2 (current) | a b | c3 c4.

  it('moves within Next up, and ignores unknown keys', () => {
    const s = playNext(playing(), [item('a'), item('b'), item('c')]);
    expect(upNextKeys(move(s, 'c', 'c2'))).toEqual(['c', 'a', 'b']);
    expect(upNextKeys(move(s, 'a', 'b'))).toEqual(['b', 'a', 'c']);
    expect(move(s, 'nope', null)).toBe(s);
    expect(move(s, 'a', 'nope')).toBe(s);
  });

  it('moves context entries anywhere in the context, played and current ones too', () => {
    const s = playContext(emptyQueue, ctx(5), 'c2');
    expect(contextKeys(move(s, 'c5', 'c2'))).toEqual(['c1', 'c2', 'c5', 'c3', 'c4']);
    expect(contextKeys(move(s, 'c3', 'c4'))).toEqual(['c1', 'c2', 'c4', 'c3', 'c5']);
    expect(contextKeys(move(s, 'c5', null))).toEqual(['c5', 'c1', 'c2', 'c3', 'c4']);
    expect(contextKeys(move(s, 'c1', 'c3'))).toEqual(['c2', 'c3', 'c1', 'c4', 'c5']);
    const c = move(s, 'c2', 'c4'); // the current entry: still current
    expect(contextKeys(c)).toEqual(['c1', 'c3', 'c4', 'c2', 'c5']);
    expect(c.current?.key).toBe('c2');
    expect(queueView(c).played.map((i) => i.key)).toEqual(['c1', 'c3', 'c4']);
  });

  it('crosses between Next up and the context only when dropped inside the other', () => {
    const s = playNext(playing(), [item('a'), item('b')]);
    // c3 dropped between a and b joins Next up.
    const x = move(s, 'c3', 'a');
    expect(upNextKeys(x)).toEqual(['a', 'c3', 'b']);
    expect(contextKeys(x)).toEqual(['c1', 'c2', 'c4']);
    // At the edges each stays in its own list.
    expect(contextKeys(move(s, 'c4', 'b'))).toEqual(['c1', 'c2', 'c4', 'c3']);
    expect(upNextKeys(move(s, 'b', 'c2'))).toEqual(['b', 'a']);
    // a dropped among the context leaves Next up.
    const y = move(s, 'a', 'c3');
    expect(upNextKeys(y)).toEqual(['b']);
    expect(contextKeys(y)).toEqual(['c1', 'c2', 'c3', 'a', 'c4']);
    // The current entry never joins Next up; one playing from Next up doesn't move.
    expect(upNextKeys(move(s, 'c2', 'a'))).toEqual(['a', 'b']);
    const n = advanceTo(s, 'a');
    expect(move(n, 'a', null)).toBe(n);
  });

  it('moving the current entry keeps it the cursor', () => {
    const s = move(playNext(playing(), [item('a')]), 'c2', 'c3'); // c2 current
    expect(s.cursor).toBe('c2');
    // Once Next up has played, the context continues after c2, not before it.
    expect(composed(advanceTo(s, 'a'))).toEqual(['c1', 'c3', 'c2', 'a', 'c4']);
  });

  it('moving the cursor while Next up plays keeps the rest of the context ahead', () => {
    let s = playNext(playing(), [item('a')]); // c2 current
    s = advanceTo(s, 'a'); // Next up plays; the cursor is c2
    const m = move(s, 'c2', 'c4');
    expect(contextKeys(m)).toEqual(['c1', 'c3', 'c4', 'c2']);
    expect(m.cursor).toBe('c1');
    expect(queueView(m).rest.map((i) => i.key)).toEqual(['c3', 'c4', 'c2']);
  });

  it('removes any entry; removing the current one moves on', () => {
    const s = playNext(playing(), [item('a'), item('b')]);
    expect(upNextKeys(remove(s, 'a'))).toEqual(['b']);
    expect(contextKeys(remove(s, 'c3'))).toEqual(['c1', 'c2', 'c4']);
    expect(contextKeys(remove(s, 'c1'))).toEqual(['c2', 'c3', 'c4']);
    const r = remove(s, 'c2');
    expect(r.current).toMatchObject({ key: 'a', from: 'upNext' });
    expect(contextKeys(r)).toEqual(['c1', 'c3', 'c4']);
    expect(r.cursor).toBe('c1'); // the context continues from c1: c3 is next after Next up
    expect(composed(r)).toEqual(['c1', 'a', 'b', 'c3', 'c4']);
    // The last entry: nothing after it, so nothing plays.
    const last = remove(playContext(emptyQueue, ctx(2), 'c2'), 'c2');
    expect(last.current).toBeNull();
    expect(contextKeys(last)).toEqual(['c1']);
  });

  it('a queued entry plays next, then is gone', () => {
    let s = playNext(playing(), [next('c4')]);
    s = advanceTo(s, 'next:c4:1');
    s = advanceTo(s, 'c3');
    expect(composed(s)).toEqual(['c1', 'c2', 'c3', 'c4']);
  });
});

describe('queueView', () => {
  it('splits the queue the way the panel shows it, after the current entry or the cursor', () => {
    let s = playNext(playing(), [item('a')]);
    expect(queueView(s)).toMatchObject({
      current: { key: 'c2' },
      upNext: [{ key: 'a' }],
    });
    expect(queueView(s).rest.map((i) => i.key)).toEqual(['c3', 'c4']);
    s = advanceTo(s, 'a'); // a Next up entry is current: the rest still follows the cursor (c2)
    expect(queueView(s).rest.map((i) => i.key)).toEqual(['c3', 'c4']);
  });

  it('lists the context before the cursor as played', () => {
    let s = playNext(playing(), [item('a')]);
    expect(queueView(s).played.map((i) => i.key)).toEqual(['c1']);
    s = advanceTo(s, 'a'); // a Next up entry is current: the cursor (c2) has been played
    expect(queueView(s).played.map((i) => i.key)).toEqual(['c1', 'c2']);
    expect(queueView(addToQueue(emptyQueue, [item('a')])).played).toEqual([]);
  });
});

describe('playlistCredit', () => {
  const PLAYLIST = 'playlist_2xxbrj4z66fx0a0mk8paz6em6v';
  const fromPlaylist = () => playContext(emptyQueue, { ...ctx(3), playlistId: PLAYLIST }, 'c1');

  it('credits the playlist for the context entry playing', () => {
    const s = fromPlaylist();
    expect(playlistCredit(s, 'c1')).toBe(PLAYLIST);
    expect(playlistCredit(advanceTo(s, 'c2'), 'c2')).toBe(PLAYLIST);
  });

  it("doesn't credit a Next up entry, or an entry that isn't current", () => {
    const s = advanceTo(playNext(fromPlaylist(), [item('a')]), 'a');
    expect(playlistCredit(s, 'a')).toBeUndefined();
    expect(playlistCredit(fromPlaylist(), 'c2')).toBeUndefined();
  });

  it("doesn't credit a track queued from elsewhere, even once Add to Queue appends it", () => {
    // Add to Queue appends to the context, but the entry keeps its Next up key.
    const added = { ...item('x'), key: nextUpKey('x', '1') };
    const s = advanceTo(addToQueue(fromPlaylist(), [added]), added.key);
    expect(s.current).toMatchObject({ key: added.key, from: 'context' });
    expect(playlistCredit(s, added.key)).toBeUndefined();
  });

  it('credits a track queued from the playlist page to that playlist', () => {
    const tagged = (id: string) => ({
      ...item('x'),
      key: nextUpKey('x', id),
      playlistId: PLAYLIST,
    });
    // Add to Queue: appended to the context.
    const end = tagged('1');
    expect(playlistCredit(advanceTo(addToQueue(fromPlaylist(), [end]), end.key), end.key)).toBe(
      PLAYLIST
    );
    // Play Next, even while something else is the context.
    const next = tagged('2');
    const other = playContext(emptyQueue, ctx(2, 'd'), 'd1');
    expect(playlistCredit(advanceTo(playNext(other, [next]), next.key), next.key)).toBe(PLAYLIST);
  });

  it('stops crediting once another context replaces the playlist', () => {
    const s = playContext(fromPlaylist(), ctx(2, 'd'), 'd1');
    expect(playlistCredit(s, 'd1')).toBeUndefined();
  });
});

describe('playingFromContext', () => {
  const fromPlaylist = () => playContext(emptyQueue, ctx(3), 'c1');

  it("is true for the context's own entries", () => {
    expect(playingFromContext(fromPlaylist())).toBe(true);
    expect(playingFromContext(advanceTo(fromPlaylist(), 'c2'))).toBe(true);
  });

  it('is false for an entry the listener added, even once Add to Queue appends it', () => {
    const added = { ...item('x'), key: nextUpKey('x', '1') };
    const appended = advanceTo(addToQueue(fromPlaylist(), [added]), added.key);
    expect(appended.current).toMatchObject({ from: 'context' });
    expect(playingFromContext(appended)).toBe(false);
    const next = { ...item('y'), key: nextUpKey('y', '2') };
    expect(playingFromContext(advanceTo(playNext(fromPlaylist(), [next]), next.key))).toBe(false);
  });

  it('is false with nothing playing', () => {
    expect(playingFromContext(emptyQueue)).toBe(false);
  });
});

describe('refreshPlaylist', () => {
  // The playlist as the draft store gives it: entries, tracks and ranges.
  const refresh = (state: QueueState, playlist: string, items: QueueItem[], crossfade?: number) =>
    refreshPlaylist(
      state,
      playlist,
      items.map((i) => ({
        entryId: i.entryId ?? i.key,
        trackId: i.trackId,
        start: i.start,
        end: i.end,
      })),
      crossfade
    );
  // A playlist's entries as its page queues them: keyed and named by entry.
  const entry = (id: string, range: { start?: number; end?: number } = {}): QueueItem => ({
    ...item(id),
    trackId: 'tweezer',
    entryId: id,
    ...range,
  });
  const chapters = [
    entry('e1', { end: 214 }),
    entry('e2', { start: 214, end: 279 }),
    entry('e3', { start: 279 }),
  ];
  const playing = (key: string, items = chapters) =>
    playContext(
      emptyQueue,
      {
        label: 'Jams',
        items,
        crossfade: 4,
        playlist: 'playlist_a',
        entryIds: items.flatMap((i) => i.entryId ?? []),
      },
      key
    );
  const ranges = (items: QueueItem[]) => items.map((i) => [i.key, i.start ?? 0, i.end ?? 'end']);

  it('gives each entry its new range: in the context, Next up, and playing', () => {
    // Play Next gives it a key of its own, as the command does; it keeps its entryId.
    const before = playNext(playing('e1'), [
      { ...entry('e3', { start: 279 }), key: nextUpKey('tweezer', 'x') },
    ]);
    const trimmed = [entry('e1', { end: 200 }), chapters[1], entry('e3', { start: 300 })];
    const after = refresh(before, 'playlist_a', trimmed, 4);
    expect(ranges(after.context?.items ?? [])).toEqual([
      ['e1', 0, 200],
      ['e2', 214, 279],
      ['e3', 300, 'end'],
    ]);
    expect(after.current?.item.end).toBe(200);
    expect(after.upNext[0]).toMatchObject({ entryId: 'e3', start: 300 });
    expect(after.upNext[0].key).not.toBe('e3'); // Next up keeps its own key
  });

  it('puts a split’s new part after its source, and drops a joined-away one', () => {
    const split = [
      entry('e1', { end: 100 }),
      entry('n1', { start: 100, end: 214 }),
      ...chapters.slice(1),
    ];
    expect(
      ranges(refresh(playing('e1'), 'playlist_a', split).context?.items ?? []).map((r) => r[0])
    ).toEqual(['e1', 'n1', 'e2', 'e3']);
    const joined = [entry('e1', { end: 279 }), chapters[2]];
    expect(refresh(playing('e1'), 'playlist_a', joined).context?.items.map((i) => i.key)).toEqual([
      'e1',
      'e3',
    ]);
  });

  it('keeps the playing entry even when the playlist drops it', () => {
    const joined = [entry('e1', { end: 279 }), chapters[2]];
    const after = refresh(playing('e2'), 'playlist_a', joined);
    expect(after.context?.items.map((i) => i.key)).toEqual(['e1', 'e2', 'e3']);
    expect(after.current?.key).toBe('e2');
  });

  it('doesn’t bring back an entry the listener removed from the queue', () => {
    const removed = remove(playing('e1'), 'e2');
    const after = refresh(removed, 'playlist_a', [entry('e1', { end: 200 }), ...chapters.slice(1)]);
    expect(after.context?.items.map((i) => i.key)).toEqual(['e1', 'e3']);
  });

  it('takes the playlist’s crossfade', () => {
    expect(refresh(playing('e1'), 'playlist_a', chapters, 0).context?.crossfade).toBe(0);
  });

  it('leaves a queue that isn’t from the playlist, and an unchanged one, as it was', () => {
    const show = playContext(emptyQueue, { label: 'A show', items: [item('a'), item('b')] }, 'a');
    expect(refresh(show, 'playlist_a', chapters, 0)).toBe(show);
    const same = playing('e1');
    expect(refresh(same, 'playlist_a', chapters, 4)).toBe(same);
  });

  it('keeps entries queued from another playlist, and gives them only their ranges', () => {
    // Playing A, with an entry of B's added to the queue (appended to A's context).
    const fromB = { ...entry('b1', { start: 30 }), key: nextUpKey('tweezer', 'b') };
    const withB = addToQueue(playing('e1'), [fromB]);
    // Editing A leaves B's entry in place.
    const editedA = refresh(withB, 'playlist_a', [entry('e1', { end: 200 }), ...chapters.slice(1)]);
    expect(editedA.context?.items.map((i) => i.entryId)).toEqual(['e1', 'e2', 'e3', 'b1']);
    // Editing B changes only its own entry's range: A's context keeps its shape.
    const editedB = refresh(withB, 'playlist_b', [entry('b1', { start: 60 }), entry('b2')]);
    expect(editedB.context?.items.map((i) => i.entryId)).toEqual(['e1', 'e2', 'e3', 'b1']);
    expect(editedB.context?.items[3].start).toBe(60);
    expect(editedB.context?.crossfade).toBe(4);
  });

  it('moves the cursor back when its entry goes while Next up plays', () => {
    // At e2, then Next up plays: the context carries on after e2 (the cursor).
    const n = { ...item('n'), key: nextUpKey('n', '1') };
    const atE2 = advanceTo(playNext(playing('e2'), [n]), n.key);
    expect(atE2.cursor).toBe('e2');
    const after = refresh(atE2, 'playlist_a', [chapters[0], chapters[2]]);
    expect(after.cursor).toBe('e1');
    expect(compose(after).map((i) => i.key)).toEqual(['e1', n.key, 'e3']);
  });

  it('waits for the next Play to add an entry whose track isn’t queued (just added)', () => {
    const added = { ...item('ghost'), entryId: 'g1', key: 'g1' };
    const after = refresh(playing('e1'), 'playlist_a', [...chapters, added]);
    expect(after.context?.items.map((i) => i.key)).toEqual(['e1', 'e2', 'e3']);
    expect(after.context?.entryIds).toEqual(['e1', 'e2', 'e3']);
  });
});
