import { describe, expect, it } from 'vitest';
import { shape } from '@/domain/__fixtures__/playlists';
import { applyOp, applyOps } from '@/domain/playlistOps';
import type { PlaylistContent, PlaylistOp } from '@/domain/playlists';
import {
  cutOut,
  groupEntries,
  insertText,
  insertTracks,
  joinAfter,
  joinNext,
  moveEntry,
  moveEntriesToGroup,
  moveToOwnGroup,
  removeEntries,
  removeText,
  saveProse,
  splitAt,
} from './editOps';

// s1 (described: e1, e2) | s2 (prose alone) | s3 (e3, t1 a text entry, e4)
const content: PlaylistContent = {
  playlistId: 'playlist_x',
  generation: 'g',
  revision: 1,
  name: 'Mix',
  segments: [
    {
      id: 's1',
      description: 'Intro',
      entries: [
        { id: 'e1', trackId: 'a' },
        { id: 'e2', trackId: 'b' },
      ],
    },
    { id: 's2', description: 'Interlude', entries: [] },
    {
      id: 's3',
      entries: [
        { id: 'e3', trackId: 'c' },
        { id: 't1', trackId: null, description: 'Words' },
        { id: 'e4', trackId: 'd' },
      ],
    },
  ],
};

const after = (op: PlaylistOp | null) => {
  expect(op).not.toBeNull();
  const result = applyOp(content, op as PlaylistOp);
  expect(result.status).toBe('applied');
  return shape(result.content);
};
const id = () => 'new';

describe('moveEntry', () => {
  it('swaps inside a segment', () => {
    expect(after(moveEntry(content, 'e2', -1))).toBe('s1:e2,e1 | s2: | s3:e3,t1,e4');
    expect(after(moveEntry(content, 'e3', 1))).toBe('s1:e1,e2 | s2: | s3:t1,e3,e4');
  });

  it('hops over prose alone into a group of its own', () => {
    expect(after(moveEntry(content, 'e2', 1, id))).toBe('s1:e1 | s2: | new:e2 | s3:e3,t1,e4');
    expect(after(moveEntry(content, 'e3', -1, id))).toBe('s1:e1,e2 | new:e3 | s2: | s3:t1,e4');
  });

  it('crosses into the next group over', () => {
    const two: PlaylistContent = {
      ...content,
      segments: [content.segments[0], content.segments[2]],
    };
    const op = moveEntry(two, 'e3', -1);
    expect(shape(applyOp(two, op as PlaylistOp).content)).toBe('s1:e1,e2,e3 | s3:t1,e4');
    const down = moveEntry(two, 'e2', 1);
    expect(shape(applyOp(two, down as PlaylistOp).content)).toBe('s1:e1 | s3:e2,e3,t1,e4');
  });

  it('stops at the ends', () => {
    expect(moveEntry(content, 'e1', -1)).toBeNull();
    expect(moveEntry(content, 'e4', 1)).toBeNull();
  });
});

describe('moveToOwnGroup', () => {
  it('splits it out right after its group, unless it’s alone', () => {
    expect(after(moveToOwnGroup(content, 'e1', id))).toBe('s1:e2 | new:e1 | s2: | s3:e3,t1,e4');
    const alone: PlaylistContent = {
      ...content,
      segments: [{ id: 's9', entries: [{ id: 'x', trackId: 'a' }] }],
    };
    expect(moveToOwnGroup(alone, 'x')).toBeNull();
  });
});

describe('saveProse', () => {
  it('sets, changes and clears each kind of prose', () => {
    expect(saveProse(content, { kind: 'note', id: 'e1' }, '  A note ')).toEqual({
      operation_type: 'update_entry',
      payload: { entry_id: 'e1', description: 'A note' },
    });
    expect(saveProse(content, { kind: 'segment', id: 's1' }, '')).toEqual({
      operation_type: 'update_segment',
      payload: { segment_id: 's1', description: null },
    });
    expect(saveProse(content, { kind: 'playlist' }, 'About')).toEqual({
      operation_type: 'update_metadata',
      payload: { description: 'About' },
    });
  });

  it('removes a text block cleared of its text', () => {
    expect(after(saveProse(content, { kind: 'text', id: 't1' }, ' '))).toBe(
      's1:e1,e2 | s2: | s3:e3,e4'
    );
    expect(after(saveProse(content, { kind: 'text', id: 's2' }, ''))).toBe(
      's1:e1,e2 | s3:e3,t1,e4'
    );
  });

  it('does nothing when nothing changed', () => {
    expect(saveProse(content, { kind: 'segment', id: 's1' }, 'Intro ')).toBeNull();
    expect(saveProse(content, { kind: 'note', id: 'e1' }, '')).toBeNull();
  });
});

describe('insertText', () => {
  it('adds a text entry inside a group, and prose alone between groups', () => {
    const within = insertText(
      content,
      { above: { id: 'e3', segmentId: 's3' }, below: { segmentId: 's3' } },
      'Hi',
      id
    );
    expect(after(within)).toBe('s1:e1,e2 | s2: | s3:e3,new,t1,e4');
    const between = insertText(
      content,
      { above: { id: 'e2', segmentId: 's1' }, below: { segmentId: 's2' } },
      'Hi',
      id
    );
    expect(after(between)).toBe('s1:e1,e2 | new: | s2: | s3:e3,t1,e4');
    const top = insertText(content, { below: { segmentId: 's1' } }, 'Hi', id);
    expect(after(top)).toBe('new: | s1:e1,e2 | s2: | s3:e3,t1,e4');
    expect(insertText(content, {}, '   ')).toBeNull();
  });
});

describe('removeText', () => {
  it('removes a text entry or prose alone', () => {
    expect(after(removeText(content, 't1'))).toBe('s1:e1,e2 | s2: | s3:e3,e4');
    expect(after(removeText(content, 's2'))).toBe('s1:e1,e2 | s3:e3,t1,e4');
  });
});

describe('insertText into a group (its end seam)', () => {
  it('adds an entry at the group’s end, not a block after it', () => {
    // Opened after the group's last row (e4): before the next segment would be a block.
    expect(
      after(insertText(content, { above: { id: 'e4', segmentId: 's3' }, into: 's3' }, 'More', id))
    ).toBe('s1:e1,e2 | s2: | s3:e3,t1,e4,new');
    // Without `into`, the same gap is a block of its own after the group.
    expect(after(insertText(content, { above: { id: 'e4', segmentId: 's3' } }, 'More', id))).toBe(
      's1:e1,e2 | s2: | s3:e3,t1,e4 | new:'
    );
  });
});

describe('insertTracks', () => {
  let n = 0;
  const id = (prefix: string) => `${prefix}_${++n}`;
  const added = (afterId: string | null) => after(insertTracks(content, afterId, ['z'], id));

  it('joins a group between two of its entries', () => {
    expect(added('e3')).toBe('s1:e1,e2 | s2: | s3:e3,playlist_entry_1,t1,e4');
  });
  it('is a group of its own after a group’s last entry, prose alone, or at the end', () => {
    expect(added('e2')).toMatch(/^s1:e1,e2 \| playlist_segment_\d+:playlist_entry_\d+ \| s2:/);
    expect(added('s2')).toMatch(/s2: \| playlist_segment_\d+:playlist_entry_\d+ \| s3:/);
    expect(added(null)).toMatch(/s3:e3,t1,e4 \| playlist_segment_\d+:playlist_entry_\d+$/);
  });
  it('joins a group at its end from the seam inside its bottom edge (into it)', () => {
    expect(after(insertTracks(content, 'e4', ['z'], id, 's3'))).toMatch(
      /^s1:e1,e2 \| s2: \| s3:e3,t1,e4,playlist_entry_\d+$/
    );
    // Into a group it isn't after: on its own, as without.
    expect(after(insertTracks(content, 'e2', ['z'], id, 's3'))).toMatch(
      /^s1:e1,e2 \| playlist_segment_\d+:playlist_entry_\d+ \| s2:/
    );
  });
  it('goes first, on its own, at the start', () => {
    expect(added('')).toMatch(/^playlist_segment_\d+:playlist_entry_\d+ \| s1:e1,e2/);
  });
  it('goes at the end when what it followed is gone', () => {
    expect(added('gone')).toMatch(/s3:e3,t1,e4 \| playlist_segment_\d+:playlist_entry_\d+$/);
  });
  it('adds nothing for no tracks', () => {
    expect(insertTracks(content, null, [])).toBeNull();
  });
});

describe('ranges: split, cut out, join', () => {
  // A Tweezer (16:21) in one segment, with a note, then a text entry and another track.
  const DURATION = 981_000;
  const jam: PlaylistContent = {
    ...content,
    segments: [
      {
        id: 's1',
        entries: [
          { id: 'e1', trackId: 'tweezer', description: 'The jam' },
          { id: 't1', trackId: null, description: 'Then' },
          { id: 'e2', trackId: 'ghost' },
        ],
      },
    ],
  };
  const ids = () => {
    let n = 0;
    return () => `new${++n}`;
  };
  const run = (c: PlaylistContent, ops: PlaylistOp[] | null) =>
    (ops ?? []).reduce((x, op) => applyOp(x, op).content, c);
  const entries = (c: PlaylistContent) =>
    c.segments[0].entries.map((e) => [e.id, e.startMs ?? 0, e.endMs ?? 'end']);

  it('splits an entry into two that meet', () => {
    const split = run(jam, splitAt(jam, 'e1', 214_000, DURATION, ids()));
    expect(entries(split)).toEqual([
      ['e1', 0, 214_000],
      ['new1', 214_000, 'end'],
      ['t1', 0, 'end'],
      ['e2', 0, 'end'],
    ]);
    expect(joinAfter(split, 'e1')).toEqual({ next: 'new1', kind: 'seam' });
  });

  it('won’t leave a side under 5 seconds, or split outside the range', () => {
    expect(splitAt(jam, 'e1', 3000, DURATION)).toBeNull();
    expect(splitAt(jam, 'e1', DURATION - 2000, DURATION)).toBeNull();
    const trimmed = run(jam, [
      { operation_type: 'update_entry', payload: { entry_id: 'e1', start_ms: 60_000 } },
    ]);
    expect(splitAt(trimmed, 'e1', 30_000, DURATION)).toBeNull();
    expect(splitAt(jam, 't1', 60_000, DURATION)).toBeNull();
  });

  it('cuts a part out, leaving a skip', () => {
    const cut = run(jam, cutOut(jam, 'e1', 180_000, 720_000, DURATION, ids()));
    expect(entries(cut).slice(0, 2)).toEqual([
      ['e1', 0, 180_000],
      ['new1', 720_000, 'end'],
    ]);
    expect(joinAfter(cut, 'e1')).toEqual({ next: 'new1', kind: 'skip' });
  });

  it('a split of a trimmed entry keeps its end on the second part', () => {
    const trimmed = run(jam, [
      { operation_type: 'update_entry', payload: { entry_id: 'e1', end_ms: 600_000 } },
    ]);
    const split = run(trimmed, splitAt(trimmed, 'e1', 300_000, DURATION, ids()));
    expect(entries(split).slice(0, 2)).toEqual([
      ['e1', 0, 300_000],
      ['new1', 300_000, 600_000],
    ]);
  });

  it('merges a seam and restores a skip back to one entry, keeping both notes', () => {
    const split = run(jam, splitAt(jam, 'e1', 214_000, DURATION, ids()));
    const noted = run(split, [
      { operation_type: 'update_entry', payload: { entry_id: 'new1', description: 'One brain' } },
    ]);
    const merged = run(noted, joinNext(noted, 'e1'));
    expect(merged.segments[0].entries[0]).toEqual({
      id: 'e1',
      trackId: 'tweezer',
      description: 'The jam\n\nOne brain',
    });
    const cut = run(jam, cutOut(jam, 'e1', 180_000, 720_000, DURATION, ids()));
    expect(run(cut, joinNext(cut, 'e1'))).toEqual(jam);
  });

  it('finds the next clip of the same track past text between them, and only that', () => {
    const chapters = run(jam, [
      {
        operation_type: 'insert_entries',
        payload: {
          segment_id: 's1',
          after_entry_id: 't1',
          entries: [{ entry_id: 'e9', track_id: 'tweezer', start_ms: 200_000 }],
        },
      },
      { operation_type: 'update_entry', payload: { entry_id: 'e1', end_ms: 214_000 } },
    ]);
    expect(joinAfter(chapters, 'e1')).toEqual({ next: 'e9', kind: 'replay' });
    expect(joinNext(chapters, 'e1')).toBeNull();
    expect(joinAfter(jam, 'e1')).toBeNull(); // whole track: nothing to join
    expect(joinAfter(jam, 'e2')).toBeNull();
  });
});

describe('bulk edits', () => {
  const after = (ops: PlaylistOp[]) => shape(applyOps(content, ops));
  const ids = () => {
    let n = 0;
    return (prefix: string) => `${prefix}_${++n}`;
  };

  it('removes in playlist order, whatever order they were picked in', () => {
    const ops = removeEntries(content, ['e4', 'e1', 'gone']);
    expect(ops.map((o) => (o.payload as { entry_id: string }).entry_id)).toEqual(['e1', 'e4']);
    expect(after(ops)).toBe('s1:e2 | s2: | s3:e3,t1');
  });

  it('leaves a segment’s note behind as text, as removing one at a time does', () => {
    expect(after(removeEntries(content, ['e2', 'e1']))).toBe('s1: | s2: | s3:e3,t1,e4');
    expect(after(removeEntries(content, ['e3', 't1', 'e4']))).toBe('s1:e1,e2 | s2:');
  });

  it('moves to the end of a group in playlist order, those in it too', () => {
    expect(after(moveEntriesToGroup(content, ['e4', 'e1', 'e3'], 's3'))).toBe(
      's1:e2 | s2: | s3:t1,e1,e3,e4'
    );
  });

  it('moves nothing when the group already ends with them', () => {
    expect(moveEntriesToGroup(content, ['e2', 'e1'], 's1')).toEqual([]);
    expect(moveEntriesToGroup(content, ['e1'], 's1')).toHaveLength(1);
  });

  it('groups where the first one was: after its segment, or before it if it led it', () => {
    expect(after(groupEntries(content, ['e4', 'e2'], ids()))).toBe(
      's1:e1 | playlist_segment_1:e2,e4 | s2: | s3:e3,t1'
    );
    expect(after(groupEntries(content, ['e3', 'e1'], ids()))).toBe(
      'playlist_segment_1:e1,e3 | s1:e2 | s2: | s3:t1,e4'
    );
  });

  it('groups nothing when they are a whole segment already', () => {
    expect(groupEntries(content, ['e1', 'e2'], ids())).toEqual([]);
    expect(after(groupEntries(content, ['e1', 'e2', 'e3'], ids()))).toBe(
      'playlist_segment_1:e1,e2,e3 | s1: | s2: | s3:t1,e4'
    );
  });
});
