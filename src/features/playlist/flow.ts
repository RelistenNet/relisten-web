import { oneLine } from '@/lib/guideMarkdown/plain';
import type { GuideBlock } from '@/lib/guideMarkdown/types';
import type { BlockEdge, PlaylistBlock, PlaylistItem, PlaylistTrackGroupRow } from './blocks';
import type { DragSource, DropTarget } from './dragOps';

// The playlist's flow as one column of rows (PlaylistArticle renders them). Every
// row has the same two cells, the rail and the content, and rows sit flush: the
// spacing between blocks is rows too. So the rail is one line drawn piecewise,
// each row drawing its own height, and nothing about a row's kind or size can
// break it.
//
// The editor lays out the same rows as the read page, so opening it, or dragging
// in it, moves nothing. It adds only what's being written (the composer, a new
// intro), the Add zone at the end, the spans of its groups (an outline drawn
// around their rows, taking no room), and, on each row, where a drop on it
// would land and the seam (a place to insert) at its edge. Pure, so tested
// (flow.test.ts).

/**
 * Space between any two things in the flow: blocks, boxes, loose cards. One gap,
 * so the space above and below a card is always the same, whatever's around it.
 */
export const SPACE = 12;

/** A row's place in a section's (tinted) box. */
export type Box = { position: 'first' | 'middle' | 'last' | 'only'; tone: 'section' };

/** The rail beside a row: the line above and below its middle, and a dot for a track. */
export type RailCell = { above: boolean; below: boolean; dot: boolean };

/**
 * Where the editor's composer (or its Add zone) sits: the rows on either side, and
 * (opened from a seam in a group, or at its end into it) the group its text goes into.
 */
export type GapAt = { key: string; above?: BlockEdge; below?: BlockEdge; into?: string };

/** Whose prose a block is: the editor edits it by this. */
export type ProseOwner =
  | { kind: 'playlist' }
  /** A described segment's comment. */
  | { kind: 'segment'; id: string }
  /** A text block: an entry's id, or a prose-only segment's. */
  | { kind: 'text'; id: string }
  /** A track's note, by entry id. */
  | { kind: 'note'; id: string };

/**
 * The editor: where a drop on this row lands, by where on it the pointer is (its
 * top edge, its bottom edge, or a card's middle, which groups with it). Whether
 * a drop there would change anything is dropOps' to say, when it happens.
 */
export type RowDrops = { top?: DropTarget; bottom?: DropTarget; center?: DropTarget };

/**
 * A place between rows to insert text or tracks (the editor's + on the rail), and
 * where what's inserted there goes. Every place is one seam:
 * - `start`: above the first row: on its own, first;
 * - `within`: between two of a group's entries: into the group, there;
 * - `end`: a group's bottom edge: into the group at its end, or on its own below
 *   it (its menu offers both, and says which);
 * - `between`: between loose rows (a lone track, text alone): on its own, there.
 */
export type Seam = {
  /** The row it's after (by key: an entry's id, or text alone's segment's); '' at the start. */
  after: string;
  place: 'start' | 'within' | 'end' | 'between';
  /** The group it's in (`within`) or ends (`end`). */
  group?: string;
  /** What's above it (a track's title, text's first words), for its name. */
  name: string;
};

/** Where a seam puts what's inserted: into its group, or on its own (as `insertText`'s `into`). */
export const seamInto = (seam: Seam, below = false) =>
  seam.place === 'within' || (seam.place === 'end' && !below) ? seam.group : undefined;

/** A seam's accessible name: where it inserts. */
export function seamLabel({ place, name }: Seam): string {
  switch (place) {
    case 'start':
      return 'Insert at top of playlist';
    case 'end':
      return `Insert at end of segment, after ${name}`;
    default:
      return `Insert after ${name}`;
  }
}

type RowBase = {
  key: string;
  rail: RailCell;
  box: Box | null;
  drop?: RowDrops;
  /** The editor: the seam on this row (a space's middle, an entry's bottom edge). */
  seam?: Seam;
  /** A track with no note, alone in its segment: its title, for its + Track Note. */
  addNote?: string;
};

export type FlowRow =
  | (RowBase & { kind: 'track'; row: PlaylistTrackGroupRow })
  | (RowBase & {
      kind: 'prose';
      owner: ProseOwner;
      prose: GuideBlock[];
      /** Its place in the flow, as the row a drop lands next to (text blocks). */
      dragRow?: { id: string; segmentId: string };
      /** What dragging it moves: itself as an entry, or as a segment's own text. */
      drag: DragSource;
    })
  | (RowBase & { kind: 'space'; height: number })
  /** The editor's composer, or its Add zone at the end. */
  | (RowBase & { kind: 'gap'; at: GapAt });

/**
 * Rows drawn together: a section (tinted), a group (the editor's outline around
 * an undescribed segment of two or more entries), or loose rows. A section or
 * group drags as one, by its label.
 */
export type FlowGroup = {
  key: string;
  segmentId?: string;
  tone?: 'section' | 'group';
  rows: FlowRow[];
  /**
   * A segment of two or more tracks with no note (its description, at the top of
   * its box): its tracks' span ("Twist → Jam"), for its + Segment Note (the
   * editor's, and the owner's read view's). Its tracks' own notes are in their
   * menus. None for one track (with text or not), text alone, or with a note.
   */
  addSegmentNote?: string;
  /**
   * A segment of two or more tracks: + Segment Text on its bottom border, a text
   * block into it at its end (as its end seam's Add Text to Segment). Its span, for
   * the name, and the row the composer opens after. None while that's open.
   */
  addSegmentText?: { name: string; after: string };
};

export type FlowOptions = {
  /** The editor: groups, drop targets, an Add zone at the end, the composer after `insertAfter`. */
  editing?: boolean;
  /** A row key to open the composer after ('' for the very start). */
  insertAfter?: string | null;
  /** The group the composer's text goes into (from a seam in it): the composer is in its frame. */
  insertInto?: string | null;
  /**
   * An undescribed segment whose new intro is being written: it gets the (empty)
   * intro row a section has, above its first entry, for the field.
   */
  intro?: string | null;
};

type Draft = FlowRow extends infer R
  ? R extends FlowRow
    ? Omit<R, 'rail' | 'box'>
    : never
  : never;
/** A row while laid out: the section it's in, if any. */
type Placed = { row: Draft; section?: string };

/** The segment a row stands for: its entry's, a comment's section, or text alone's own. */
const segmentOf = (r: Draft): string | undefined =>
  r.kind === 'track'
    ? r.row.segmentId
    : r.kind === 'prose'
      ? (r.dragRow?.segmentId ?? (r.owner.kind === 'segment' ? r.owner.id : undefined))
      : r.kind === 'gap'
        ? r.at.into
        : undefined;

/** The entry a row is (a track, or a text entry): what a drop lands next to. */
const entryOf = (r: Draft): BlockEdge | undefined =>
  r.kind === 'track'
    ? { id: r.row.id, segmentId: r.row.segmentId }
    : r.kind === 'prose' && r.dragRow && r.dragRow.id !== r.dragRow.segmentId
      ? r.dragRow
      : undefined;

const edgeOf = (r: Draft): BlockEdge | undefined =>
  entryOf(r) ??
  (r.kind === 'prose'
    ? (r.dragRow ??
      (r.owner.kind === 'segment' ? { id: r.owner.id, segmentId: r.owner.id } : undefined))
    : undefined);

/** A segment's intro (a section's description), above its entries. */
const introRow = (key: string, segmentId: string, prose: GuideBlock[]): Draft => ({
  kind: 'prose',
  key,
  owner: { kind: 'segment', id: segmentId },
  prose,
  drag: { kind: 'prose', id: segmentId, role: 'intro' },
});

/** Rows for a block's items: tracks and text, `apart` inserting space between loose cards. */
function itemRows(items: PlaylistItem[], apart: boolean): Draft[] {
  const rows: Draft[] = [];
  for (const item of items) {
    if (item.kind === 'text') {
      // Text alone is a segment of its own (its key is the segment's); other text is
      // an entry in a segment of tracks.
      const alone = item.key === item.segmentId;
      rows.push({
        kind: 'prose',
        key: item.key,
        owner: { kind: 'text', id: item.key },
        prose: item.prose,
        dragRow: { id: item.key, segmentId: item.segmentId },
        drag: alone
          ? { kind: 'prose', id: item.segmentId, role: 'alone' }
          : { kind: 'entry', id: item.key },
      });
      continue;
    }
    item.rows.forEach((row, i) => {
      if (apart && i > 0) rows.push({ kind: 'space', key: `space:${row.id}`, height: SPACE });
      rows.push({ kind: 'track', key: row.id, row });
    });
  }
  return rows;
}

/** The flow's rows, grouped by section and (in the editor) group. */
export function flowRows(
  blocks: readonly PlaylistBlock[],
  { editing = false, insertAfter = null, insertInto = null, intro = null }: FlowOptions = {}
): FlowGroup[] {
  // The read page's rows, in order: blocks, with space between them.
  let placed: Placed[] = [];
  blocks.forEach((block, b) => {
    if (b > 0) placed.push({ row: { kind: 'space', key: `space:${block.key}`, height: SPACE } });
    if (block.kind === 'section') {
      // Its intro first, if it has one (a section boxed for its text may not).
      const rows = [
        ...(block.intro.length
          ? [introRow(`${block.key}:intro`, block.segmentId, block.intro)]
          : []),
        ...itemRows(block.items, false),
      ];
      placed.push(...rows.map((row) => ({ row, section: block.segmentId })));
    } else placed.push(...itemRows([block], true).map((row) => ({ row })));
  });

  if (editing) placed = editorRows(placed, { insertAfter, insertInto, intro });

  // Each gap's neighbours, now that everything's in place.
  const edges = placed.map((p) => edgeOf(p.row));
  placed = placed.map((p, i) =>
    p.row.kind === 'gap'
      ? {
          ...p,
          row: {
            ...p.row,
            at: {
              ...p.row.at,
              above: edges.slice(0, i).findLast(Boolean),
              below: edges.slice(i + 1).find(Boolean),
            },
          },
        }
      : p
  );

  const groups = groupRows(placed, editing);
  const drops = editing ? dropTargets(placed, groups) : undefined;
  const seams = editing ? seamsOf(placed, groups, insertAfter) : undefined;

  // The rail runs from the first track's dot to the last's.
  const first = placed.findIndex((p) => p.row.kind === 'track');
  const last = placed.findLastIndex((p) => p.row.kind === 'track');
  let i = 0;
  // Segments of two or more tracks: their note is the segment's, not each track's.
  const tracksIn = new Map<string, number>();
  for (const { row } of placed)
    if (row.kind === 'track')
      tracksIn.set(row.row.segmentId, (tracksIn.get(row.row.segmentId) ?? 0) + 1);
  const multi = new Set([...tracksIn].filter(([, n]) => n > 1).map(([id]) => id));
  return groups.map((group) => ({
    ...group,
    ...addSegmentNoteOf(group),
    ...addSegmentTextOf(group, insertAfter),
    rows: group.rows.map((draft, j, all) => {
      const at = i++;
      const inRange = first >= 0 && at >= first && at <= last;
      const position =
        all.length === 1 ? 'only' : j === 0 ? 'first' : j === all.length - 1 ? 'last' : 'middle';
      return {
        ...draft,
        box: group.tone === 'section' ? { position, tone: 'section' } : null,
        ...(drops?.[at] && { drop: drops[at] }),
        ...(seams?.[at] && { seam: seams[at] }),
        ...addNoteOf(draft, multi),
        rail: {
          above: inRange && at > first,
          below: inRange && at < last,
          dot: draft.kind === 'track',
        },
      } as FlowRow;
    }),
  }));
}

/** The editor's additions: a new intro's row, the composer, and the Add zone at the end. */
function editorRows(
  placed: Placed[],
  {
    insertAfter,
    insertInto,
    intro,
  }: { insertAfter: string | null; insertInto: string | null; intro: string | null }
): Placed[] {
  const out = [...placed];
  // A first intro (a group's, a lone track's, a section boxed for its text): above
  // its first entry, where it will show, and in its box if it has one.
  const hasIntroRow = out.some(
    (p) => p.row.kind === 'prose' && p.row.owner.kind === 'segment' && p.row.owner.id === intro
  );
  if (intro && !hasIntroRow) {
    const at = out.findIndex((p) => segmentOf(p.row) === intro);
    if (at >= 0)
      out.splice(at, 0, { row: introRow(`intro:${intro}`, intro, []), section: out[at].section });
  }
  if (insertAfter !== null) {
    const gap: Draft = {
      kind: 'gap',
      key: `gap:${insertAfter}`,
      at: { key: insertAfter, ...(insertInto && { into: insertInto }) },
    };
    const at = insertAfter ? out.findIndex((p) => p.row.key === insertAfter) : -1;
    const { section } = out[at] ?? {};
    // Inside a section, it's in the section, except after its last row when it isn't
    // going into it: then it's below the box, where what's written there will show.
    const last = section !== undefined && out[at + 1]?.section !== section;
    if (at >= 0)
      out.splice(at + 1, 0, { row: gap, section: last && !insertInto ? undefined : section });
    else out.unshift({ row: gap });
  }
  // Before everything: a place to drop with no height (its target reaches up into
  // the space above the flow), so something can go first, even before a section.
  out.unshift({ row: { kind: 'space', key: 'space:start', height: 0 } });
  // After everything: space, as between blocks, so something can go last, on its
  // own (a last group's bottom edge is into the group). Then the Add zone.
  out.push({ row: { kind: 'space', key: 'space:end', height: SPACE } });
  out.push({ row: { kind: 'gap', key: 'gap:end', at: { key: 'end' } } });
  return out;
}

/** Undescribed segments of two or more entries: groups, in the editor. */
function groupSegments(placed: Placed[]): Set<string> {
  const count = new Map<string, number>();
  for (const { row, section } of placed) {
    const entry = entryOf(row);
    const intro = row.kind === 'prose' && row.owner.kind === 'segment' ? row.owner.id : undefined;
    const segment = section ? undefined : (entry?.segmentId ?? intro);
    if (segment) count.set(segment, (count.get(segment) ?? 0) + 1);
  }
  return new Set([...count].filter(([, n]) => n > 1).map(([id]) => id));
}

/** Sections, the editor's groups, and the loose rows between them. */
function groupRows(
  placed: Placed[],
  editing: boolean
): (Omit<FlowGroup, 'rows'> & { rows: Draft[] })[] {
  const grouped = editing ? groupSegments(placed) : new Set<string>();
  const out: (Omit<FlowGroup, 'rows'> & { rows: Draft[] })[] = [];
  for (let i = 0; i < placed.length;) {
    const { row, section } = placed[i];
    if (section) {
      let j = i;
      while (j < placed.length && placed[j].section === section) j++;
      out.push({
        key: `section:${section}`,
        segmentId: section,
        tone: 'section',
        rows: placed.slice(i, j).map((p) => p.row),
      });
      i = j;
      continue;
    }
    const segment = segmentOf(row);
    if (segment && grouped.has(segment)) {
      // From its first row to its last, with the space between them.
      const end = placed.findLastIndex((p) => !p.section && segmentOf(p.row) === segment);
      out.push({
        key: `group:${segment}`,
        segmentId: segment,
        tone: 'group',
        rows: placed.slice(i, end + 1).map((p) => p.row),
      });
      i = end + 1;
      continue;
    }
    const last = out.at(-1);
    if (last && !last.tone) last.rows.push(row);
    else out.push({ key: `loose:${row.key}`, rows: [row] });
    i++;
  }
  return out;
}

/**
 * Where a drop on each row lands (by its index in `placed`). Next to an entry in
 * a section or group: into it, there. Next to anything else (a lone track, text
 * alone): a place of its own, between segments. A card's middle: into its
 * segment, after it (a lone track becomes a group). Space between rows: between
 * the rows around it, by the same rule.
 */
function dropTargets(
  placed: Placed[],
  groups: { tone?: string; segmentId?: string; rows: Draft[] }[]
) {
  const boxOf = new Map<Draft, string>();
  for (const g of groups)
    if (g.tone && g.segmentId) for (const r of g.rows) boxOf.set(r, g.segmentId);
  const segments = placed.map((p) => segmentOf(p.row));
  const segmentBefore = (i: number) => segments.slice(0, i).findLast((s) => s !== undefined);
  const segmentAfter = (i: number) => segments.slice(i + 1).find((s) => s !== undefined);
  const gap = (above?: string, below?: string): DropTarget => ({ kind: 'gap', above, below });
  const next = (entry: BlockEdge, edge: 'top' | 'bottom'): DropTarget => ({
    kind: 'row',
    rowId: entry.id,
    segmentId: entry.segmentId,
    edge,
  });

  return placed.map(({ row }, i): RowDrops | undefined => {
    const segment = segments[i];
    const box = boxOf.get(row);
    const entry = entryOf(row);
    if (entry) {
      const edges: RowDrops = box
        ? { top: next(entry, 'top'), bottom: next(entry, 'bottom') }
        : { top: gap(segmentBefore(i), segment), bottom: gap(segment, segmentAfter(i)) };
      return row.kind === 'track' ? { ...edges, center: next(entry, 'bottom') } : edges;
    }
    if (row.kind === 'prose' && segment) {
      // A section's intro: anywhere on it, into the section, before its first entry
      // (the intro always shows first, so that's where it lands: the line is drawn
      // under the intro). Before the section, on its own, is the space above the box.
      if (row.owner.kind === 'segment') {
        const below = placed.slice(i + 1).find((p) => entryOf(p.row)?.segmentId === segment);
        const first = below && entryOf(below.row);
        return first ? { bottom: next(first, 'top') } : undefined;
      }
      // Text alone.
      return { top: gap(segmentBefore(i), segment), bottom: gap(segment, segmentAfter(i)) };
    }
    if (row.kind === 'space') {
      const above = placed.slice(0, i).findLast((p) => segmentOf(p.row) !== undefined);
      const below = placed.slice(i + 1).find((p) => segmentOf(p.row) !== undefined);
      const aboveEntry = above && entryOf(above.row);
      // Within a group (between two of its entries): into it.
      if (aboveEntry && box && below && segmentOf(below.row) === aboveEntry.segmentId)
        return { center: next(aboveEntry, 'bottom') };
      return { center: gap(above && segmentOf(above.row), below && segmentOf(below.row)) };
    }
    return undefined;
  });
}

/** A row's name, for the seam below it: a track's title, or text's first words. */
function nameOf(row: Draft): string {
  if (row.kind === 'track')
    return row.row.kind === 'track' ? (row.row.trackTitle ?? 'Track') : 'Unavailable track';
  if (row.kind === 'prose') {
    const words = oneLine(row.prose);
    return words.length > 40 ? `“${words.slice(0, 39).trimEnd()}…”` : `“${words || 'Text'}”`;
  }
  return '';
}

/**
 * The seams (by index in `placed`): one above the first row, one at each space
 * between loose rows and blocks, and one at the bottom edge of each entry in a
 * group that's flush with the next, or last (its end, which also stands for the
 * space below the box). None after everything (the Add rows are there), and none
 * where something's being inserted already.
 */
function seamsOf(
  placed: Placed[],
  groups: { tone?: string; segmentId?: string; rows: Draft[] }[],
  open: string | null
): (Seam | undefined)[] {
  const boxOf = new Map<Draft, string>();
  for (const g of groups)
    if (g.tone && g.segmentId) for (const r of g.rows) boxOf.set(r, g.segmentId);
  const content = (r: Draft) => r.kind === 'track' || r.kind === 'prose';
  const seam = (above: Draft, rest: Omit<Seam, 'after' | 'name'>) =>
    above.key !== open ? { after: above.key, name: nameOf(above), ...rest } : undefined;
  return placed.map(({ row }, i): Seam | undefined => {
    const box = boxOf.get(row);
    if (row.kind === 'space') {
      if (row.key === 'space:start')
        return open !== '' && placed.some((p) => content(p.row))
          ? { after: '', place: 'start', name: '' }
          : undefined;
      if (row.key === 'space:end') return undefined;
      // What it's after: the nearest track or text above (not the composer).
      const above = placed.slice(0, i).findLast((p) => content(p.row))?.row;
      if (!above) return undefined;
      if (box) return seam(above, { place: 'within', group: box });
      // Below a box: its end's seam has it.
      return boxOf.has(above) ? undefined : seam(above, { place: 'between' });
    }
    if (!box || !entryOf(row)) return undefined;
    // An entry in a group: at its bottom edge, unless a space below it has the seam.
    const next = placed.slice(i + 1).find((p) => p.row.kind !== 'gap')?.row;
    if (next?.kind === 'space' && boxOf.get(next) === box) return undefined;
    const end = !next || boxOf.get(next) !== box;
    return seam(row, { place: end ? 'end' : 'within', group: box });
  });
}

/** A track's title, for a control's name. */
const titleOf = (row: PlaylistTrackGroupRow) =>
  row.kind === 'track' ? (row.trackTitle ?? 'Track') : 'Unavailable track';

/**
 * + Track Note on a track with nothing written, alone in its segment (in a segment
 * of two or more, the note is the segment's: its tracks' are in their menus; a
 * just-added track, still being looked up, waits): `{ addNote: title }`, or nothing.
 */
function addNoteOf(row: Draft, multi: ReadonlySet<string>): { addNote?: string } {
  if (row.kind !== 'track' || ('pending' in row.row && row.row.pending)) return {};
  if (multi.has(row.row.segmentId)) return {};
  const { description, prose } = row.row;
  return description?.trim() || prose?.length ? {} : { addNote: titleOf(row.row) };
}

/** A segment's tracks, when it has two or more: what its pills are for. */
const multiTracks = (group: { segmentId?: string; tone?: string; rows: Draft[] }) => {
  if (!group.segmentId || !group.tone) return [];
  const tracks = group.rows.flatMap((r) => (r.kind === 'track' ? [r.row] : []));
  return tracks.length > 1 ? tracks : [];
};

/** A segment's span, by its ends: "Twist → Jam", "Twist → … → Bag". */
function spanOf(tracks: PlaylistTrackGroupRow[]) {
  const first = titleOf(tracks[0]);
  const last = titleOf(tracks[tracks.length - 1]);
  return tracks.length > 2 ? `${first} → … → ${last}` : `${first} → ${last}`;
}

/**
 * + Segment Note on a segment of two or more tracks with no note (one track's, in
 * a box with text or loose, is in its menu, to keep the flow quiet; text alone has
 * nothing to describe): `{ addSegmentNote: "First → Last" }`.
 */
function addSegmentNoteOf(group: { segmentId?: string; tone?: string; rows: Draft[] }): {
  addSegmentNote?: string;
} {
  if (group.rows.some((r) => r.kind === 'prose' && r.owner.kind === 'segment')) return {};
  const tracks = multiTracks(group);
  return tracks.length ? { addSegmentNote: spanOf(tracks) } : {};
}

/**
 * + Segment Text on a segment of two or more tracks (note or not): a text block at
 * its end, after its last entry (its end seam's place). None while the composer is
 * open there.
 */
function addSegmentTextOf(
  group: { segmentId?: string; tone?: string; rows: Draft[] },
  open: string | null
): { addSegmentText?: { name: string; after: string } } {
  const tracks = multiTracks(group);
  const last = group.rows.findLast((r) => entryOf(r));
  if (!tracks.length || !last || last.key === open) return {};
  return { addSegmentText: { name: spanOf(tracks), after: last.key } };
}
