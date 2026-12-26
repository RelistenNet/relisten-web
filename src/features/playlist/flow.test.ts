import { describe, expect, it } from 'vitest';
import type { PlaylistBlock } from './blocks';
import { prose, track } from './__fixtures__/rows';
import { type FlowRow, flowRows, type Seam, seamInto, seamLabel, SPACE } from './flow';

// Intro text | section s1 (its intro, a, b) | loose: c, d (group s2), e (alone, s3) | closing text
const blocks: PlaylistBlock[] = [
  { kind: 'text', key: 'intro', segmentId: 'intro', prose },
  {
    kind: 'section',
    key: 'section:s1',
    segmentId: 's1',
    items: [{ kind: 'tracks', key: 'a', rows: [track('a', 's1'), track('b', 's1')] }],
    intro: prose,
  },
  { kind: 'tracks', key: 'c', rows: [track('c', 's2'), track('d', 's2'), track('e', 's3')] },
  { kind: 'text', key: 'outro', segmentId: 'outro', prose },
];

const rowsOf = (groups: ReturnType<typeof flowRows>) => groups.flatMap((g) => g.rows);
const keys = (groups: ReturnType<typeof flowRows>) => rowsOf(groups).map((r) => r.key);
const row = (groups: ReturnType<typeof flowRows>, key: string) =>
  rowsOf(groups).find((r) => r.key === key) as FlowRow;
/** A compact picture: key, then the rail (│ above, ● dot, │ below). */
const picture = (rows: FlowRow[]) =>
  rows.map(
    (r) =>
      `${r.key}:${r.rail.above ? '│' : ' '}${r.rail.dot ? '●' : '·'}${r.rail.below ? '│' : ' '}`
  );

describe('flowRows', () => {
  it('runs the rail from the first track to the last, through everything between', () => {
    expect(picture(rowsOf(flowRows(blocks)))).toEqual([
      'intro: · ',
      'space:section:s1: · ',
      'section:s1:intro: · ',
      'a: ●│',
      'b:│●│',
      'space:c:│·│',
      'c:│●│',
      'space:d:│·│',
      'd:│●│',
      'space:e:│·│',
      'e:│● ',
      'space:outro: · ',
      'outro: · ',
    ]);
  });

  it('spaces blocks and loose cards evenly, and boxes a section flush', () => {
    const groups = flowRows(blocks);
    const height = (key: string) => {
      const r = row(groups, key);
      return r.kind === 'space' ? r.height : null;
    };
    expect(height('space:section:s1')).toBe(SPACE);
    expect(height('space:d')).toBe(SPACE);
    const section = groups.find((g) => g.segmentId === 's1');
    expect(section?.rows.map((r) => `${r.box?.tone}:${r.box?.position}`)).toEqual([
      'section:first',
      'section:middle',
      'section:last',
    ]);
  });

  it('lays out the editor with the read page’s rows: opening it moves nothing', () => {
    const read = keys(flowRows(blocks));
    const edit = keys(flowRows(blocks, { editing: true }));
    // Only drop places at the start (zero-height) and end, and the Add zone, are new.
    expect(edit).toEqual(['space:start', ...read, 'space:end', 'gap:end']);
    expect(row(flowRows(blocks, { editing: true }), 'space:start')).toMatchObject({ height: 0 });
  });

  it('outlines a segment of two or more entries as a group, in the editor only', () => {
    expect(flowRows(blocks).some((g) => g.tone === 'group')).toBe(false);
    const group = flowRows(blocks, { editing: true }).find((g) => g.tone === 'group');
    expect(group).toMatchObject({ key: 'group:s2', segmentId: 's2' });
    expect(group?.rows.map((r) => r.key)).toEqual(['c', 'space:d', 'd']);
  });

  it('says where a drop on each row lands, by its edges and a card’s middle', () => {
    const groups = flowRows(blocks, { editing: true });
    // In a section (or group): next to the entry, inside it.
    expect(row(groups, 'a').drop).toEqual({
      top: { kind: 'row', rowId: 'a', segmentId: 's1', edge: 'top' },
      bottom: { kind: 'row', rowId: 'a', segmentId: 's1', edge: 'bottom' },
      center: { kind: 'row', rowId: 'a', segmentId: 's1', edge: 'bottom' },
    });
    expect(row(groups, 'd').drop?.top).toEqual({
      kind: 'row',
      rowId: 'd',
      segmentId: 's2',
      edge: 'top',
    });
    // A lone track: on its own, either side of it; its middle makes a group.
    expect(row(groups, 'e').drop).toEqual({
      top: { kind: 'gap', above: 's2', below: 's3' },
      bottom: { kind: 'gap', above: 's3', below: 'outro' },
      center: { kind: 'row', rowId: 'e', segmentId: 's3', edge: 'bottom' },
    });
    // Space inside a group: into it; between blocks: on its own there.
    expect(row(groups, 'space:d').drop).toEqual({
      center: { kind: 'row', rowId: 'c', segmentId: 's2', edge: 'bottom' },
    });
    expect(row(groups, 'space:c').drop).toEqual({
      center: { kind: 'gap', above: 's1', below: 's2' },
    });
    // Before everything.
    expect(row(groups, 'space:start').drop).toEqual({
      center: { kind: 'gap', above: undefined, below: 'intro' },
    });
    // A section's intro, anywhere on it: into the section, before its first entry.
    expect(row(groups, 'section:s1:intro').drop).toEqual({
      bottom: { kind: 'row', rowId: 'a', segmentId: 's1', edge: 'top' },
    });
    // Readers get none.
    expect(rowsOf(flowRows(blocks)).some((r) => r.drop)).toBe(false);
  });

  it('drops after a last group on its own, in the space below it', () => {
    // A group's last entry's bottom edge is into the group: the space is below that.
    const groups = flowRows(
      [{ kind: 'tracks', key: 'c', rows: [track('c', 's2'), track('d', 's2')] }],
      { editing: true }
    );
    expect(row(groups, 'd').drop?.bottom).toMatchObject({ kind: 'row', segmentId: 's2' });
    expect(row(groups, 'space:end').drop).toEqual({ center: { kind: 'gap', above: 's2' } });
  });

  it('puts the composer after the row it was opened from, in its section', () => {
    const groups = flowRows(blocks, { editing: true, insertAfter: 'a' });
    expect(groups.find((g) => g.segmentId === 's1')?.rows.map((r) => r.key)).toEqual([
      'section:s1:intro',
      'a',
      'gap:a',
      'b',
    ]);
    const gap = row(groups, 'gap:a');
    expect(gap.kind === 'gap' && gap.at).toEqual({
      key: 'a',
      above: { id: 'a', segmentId: 's1' },
      below: { id: 'b', segmentId: 's1' },
    });
  });

  it('lays out a new intro’s row above its segment’s first entry, in its group', () => {
    const lone = flowRows(blocks, { editing: true, intro: 's3' });
    expect(keys(lone).indexOf('intro:s3')).toBe(keys(lone).indexOf('e') - 1);
    // A lone track with an intro being written is outlined as a group while it is.
    expect(lone.find((g) => g.key === 'group:s3')?.rows.map((r) => r.key)).toEqual([
      'intro:s3',
      'e',
    ]);
    const intro = row(lone, 'intro:s3');
    expect(intro.kind === 'prose' && intro.owner).toEqual({ kind: 'segment', id: 's3' });
    // A section has its own already.
    expect(keys(flowRows(blocks, { editing: true, intro: 's1' }))).not.toContain('intro:s1');
  });
});

describe('a group’s end seam, into it', () => {
  it('lays the composer out at the end of the group, in its frame', () => {
    const groups = flowRows(blocks, { editing: true, insertAfter: 'd', insertInto: 's2' });
    expect(groups.find((g) => g.key === 'group:s2')?.rows.map((r) => r.key)).toEqual([
      'c',
      'space:d',
      'd',
      'gap:d',
    ]);
    const gap = row(groups, 'gap:d');
    expect(gap.kind === 'gap' && gap.at.into).toBe('s2');
  });
});

describe('seams (where the editor inserts)', () => {
  const seams = (groups: ReturnType<typeof flowRows>) =>
    rowsOf(groups).flatMap((r) =>
      r.seam
        ? [
            `${r.key} → ${r.seam.place} after ${r.seam.after || '(start)'}${
              r.seam.group ? ` in ${r.seam.group}` : ''
            }`,
          ]
        : []
    );

  it('puts one at every place between rows, saying where what’s inserted goes', () => {
    expect(seams(flowRows(blocks, { editing: true }))).toEqual([
      // Above everything.
      'space:start → start after (start)',
      // After text alone, before the section: on its own.
      'space:section:s1 → between after intro',
      // Between the section's entries: into it. Its bottom edge: its end (into it,
      // or below it), and no second seam in the space below.
      'a → within after a in s1',
      'b → end after b in s1',
      // A group whose entries have space between them: the space has it.
      'space:d → within after c in s2',
      'd → end after d in s2',
      'space:outro → between after e',
    ]);
  });

  it('puts what’s inserted into the group, or (at its end, if chosen) below it', () => {
    const all = rowsOf(flowRows(blocks, { editing: true })).flatMap((r) =>
      r.seam ? [r.seam] : []
    );
    const at = (after: string): Seam => {
      const seam = all.find((s) => s.after === after);
      if (!seam) throw new Error(`no seam after ${after}`);
      return seam;
    };
    expect(seamInto(at('a'))).toBe('s1');
    expect(seamInto(at('b'))).toBe('s1');
    expect(seamInto(at('b'), true)).toBeUndefined();
    expect(seamInto(at('e'))).toBeUndefined();
    expect(seamInto(at(''))).toBeUndefined();
  });

  it('has none for readers, or where something’s being inserted already', () => {
    expect(rowsOf(flowRows(blocks)).some((r) => r.seam)).toBe(false);
    const open = seams(flowRows(blocks, { editing: true, insertAfter: 'b', insertInto: 's1' }));
    expect(open.filter((s) => s.includes('after b'))).toEqual([]);
    const top = seams(flowRows(blocks, { editing: true, insertAfter: '' }));
    expect(top.filter((s) => s.includes('start'))).toEqual([]);
    // Nothing yet: the Add rows are all there is.
    expect(seams(flowRows([], { editing: true }))).toEqual([]);
  });

  it('names each by where it inserts', () => {
    const named = rowsOf(flowRows(blocks, { editing: true })).flatMap((r) =>
      r.seam ? [seamLabel(r.seam)] : []
    );
    expect(named.slice(0, 4)).toEqual([
      'Insert at top of playlist',
      'Insert after “x”',
      'Insert after Track',
      'Insert at end of segment, after Track',
    ]);
  });
});

describe('the composer below a section', () => {
  it('opens below the box, not in it, when it isn’t going into it', () => {
    const groups = flowRows(blocks, { editing: true, insertAfter: 'b' });
    expect(groups.find((g) => g.segmentId === 's1')?.rows.map((r) => r.key)).toEqual([
      'section:s1:intro',
      'a',
      'b',
    ]);
    expect(keys(groups).indexOf('gap:b')).toBe(keys(groups).indexOf('b') + 1);
    // Into it: at its end, in the box.
    const into = flowRows(blocks, { editing: true, insertAfter: 'b', insertInto: 's1' });
    expect(into.find((g) => g.segmentId === 's1')?.rows.map((r) => r.key)).toContain('gap:b');
  });
});

describe('+ Track Note and + Segment Note (writing added from the thing itself)', () => {
  it('offers + Track Note on a track alone in its segment with nothing written', () => {
    const noted = { ...track('n', 's9'), description: 'A note', trackTitle: 'Ghost' };
    const pending = { ...track('p', 's8'), kind: 'unavailable', pending: true };
    const rows = rowsOf(
      flowRows(
        [
          {
            kind: 'tracks',
            key: 'a',
            rows: [{ ...track('a', 's7'), trackTitle: 'Twist' } as never],
          },
          { kind: 'tracks', key: 'n', rows: [noted as never] },
          { kind: 'tracks', key: 'p', rows: [pending as never] },
        ],
        { editing: true }
      )
    );
    const note = (key: string) => rows.find((r) => r.key === key)?.addNote;
    expect(note('a')).toBe('Twist');
    // Written already (its pencil has it), or still being looked up: none.
    expect(note('n')).toBeUndefined();
    expect(note('p')).toBeUndefined();
  });

  it('gives a segment of two or more tracks one + Segment Note, and its tracks none', () => {
    const groups = flowRows(
      [
        ...blocks,
        {
          kind: 'section',
          key: 'section:s5',
          segmentId: 's5',
          items: [{ kind: 'text', key: 't5', segmentId: 's5', prose }],
          intro: [],
        },
        {
          kind: 'section',
          key: 'section:s6',
          segmentId: 's6',
          items: [
            { kind: 'tracks', key: 'f', rows: [track('f', 's6')] },
            { kind: 'text', key: 't6', segmentId: 's6', prose },
          ],
          intro: [],
        },
      ],
      { editing: true }
    );
    const segment = (key: string) => groups.find((g) => g.key === key)?.addSegmentNote;
    const note = (key: string) => rowsOf(groups).find((r) => r.key === key)?.addNote;
    // s1 (a, b) has its note; s2 (c, d) has none; s3 (e) is a loose track; s5 is text
    // alone; s6 is one track and text.
    expect(segment('section:s1')).toBeUndefined();
    expect(segment('group:s2')).toBe('Track → Track');
    expect(groups.some((g) => g.rows.some((r) => r.key === 'e') && g.addSegmentNote)).toBe(false);
    expect(segment('section:s5')).toBeUndefined();
    expect(segment('section:s6')).toBeUndefined();
    // Tracks in a segment of two or more: their notes are in their menus.
    expect([note('a'), note('b'), note('c'), note('d')]).toEqual([
      undefined,
      undefined,
      undefined,
      undefined,
    ]);
    // Alone in their segments: their own.
    expect([note('e'), note('f')]).toEqual(['Track', 'Track']);
    // While its note is being written (its row is there): none.
    expect(
      flowRows(blocks, { editing: true, intro: 's2' }).find((g) => g.key === 'group:s2')
        ?.addSegmentNote
    ).toBeUndefined();
  });

  it('names a longer segment by its ends', () => {
    const titled = (id: string, title: string) => ({ ...track(id, 'sx'), trackTitle: title });
    const [group] = flowRows([
      {
        kind: 'section',
        key: 'section:sx',
        segmentId: 'sx',
        items: [
          {
            kind: 'tracks',
            key: 'x1',
            rows: [titled('x1', 'Twist'), titled('x2', 'Jam'), titled('x3', 'Bag')] as never,
          },
        ],
        intro: [],
      },
    ]);
    expect(group.addSegmentNote).toBe('Twist → … → Bag');
  });
});

describe('+ Segment Text (a text block at a segment’s end)', () => {
  it('offers it on a segment of two or more tracks, after its last entry', () => {
    const groups = flowRows(
      [
        ...blocks,
        {
          kind: 'section',
          key: 'section:s6',
          segmentId: 's6',
          items: [
            { kind: 'tracks', key: 'f', rows: [track('f', 's6')] },
            { kind: 'text', key: 't6', segmentId: 's6', prose },
          ],
          intro: [],
        },
      ],
      { editing: true }
    );
    const text = (key: string) => groups.find((g) => g.key === key)?.addSegmentText;
    // With a note or without: two or more tracks is the rule.
    expect(text('section:s1')).toEqual({ name: 'Track → Track', after: 'b' });
    expect(text('group:s2')).toEqual({ name: 'Track → Track', after: 'd' });
    // One track (with text), or a loose track: none.
    expect(text('section:s6')).toBeUndefined();
    expect(groups.some((g) => g.rows.some((r) => r.key === 'e') && g.addSegmentText)).toBe(false);
  });

  it('has none while the composer is open at the segment’s end', () => {
    const groups = flowRows(blocks, { editing: true, insertAfter: 'b', insertInto: 's1' });
    expect(groups.find((g) => g.segmentId === 's1')?.addSegmentText).toBeUndefined();
  });
});
