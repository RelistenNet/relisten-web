import { findEntry, type NewId, normalizeText } from '@/domain/playlistOps';
import type { PlaylistContent, PlaylistContentSegment, PlaylistOp } from '@/domain/playlists';
import { newTypeId } from '@/domain/typeid';
import type { ProseOwner } from './flow';

// The editor's menu actions as operations (docs/playlist-editing.md). Authors
// never pick a storage shape: where they act decides it. Pure, so the moves at
// segment boundaries are tested (editOps.test.ts).

/**
 * Moves an entry one place up or down. Inside its segment it swaps with its
 * neighbor; at the segment's edge it crosses into the next segment over (the end
 * of the one above, the start of the one below), or, past a segment of prose
 * alone, into a new segment of its own on the far side. Null at the very top or
 * bottom.
 */
export function moveEntry(
  content: PlaylistContent,
  entryId: string,
  direction: -1 | 1,
  newId: NewId = newTypeId
): PlaylistOp | null {
  const at = findEntry(content, entryId);
  if (!at) return null;
  const { segment, segmentIndex: si, entryIndex: ei } = at;
  const neighbor = segment.entries[ei + direction];
  if (neighbor) {
    return {
      operation_type: 'move_entry',
      payload: {
        entry_id: entryId,
        destination:
          direction < 0
            ? { segment_id: segment.id, before_entry_id: neighbor.id }
            : { segment_id: segment.id, after_entry_id: neighbor.id },
      },
    };
  }
  const next: PlaylistContentSegment | undefined = content.segments[si + direction];
  if (!next) return null;
  if (next.entries.length === 0) {
    // Prose alone: hop over it, into a group of its own.
    return {
      operation_type: 'move_entry',
      payload: {
        entry_id: entryId,
        destination:
          direction < 0
            ? { new_segment_id: newId('playlist_segment'), before_segment_id: next.id }
            : { new_segment_id: newId('playlist_segment'), after_segment_id: next.id },
      },
    };
  }
  return {
    operation_type: 'move_entry',
    payload: {
      entry_id: entryId,
      destination:
        direction < 0
          ? { segment_id: next.id }
          : { segment_id: next.id, before_entry_id: next.entries[0].id },
    },
  };
}

/** Out of its group, into one of its own right after it. */
export function moveToOwnGroup(
  content: PlaylistContent,
  entryId: string,
  newId: NewId = newTypeId
): PlaylistOp | null {
  const at = findEntry(content, entryId);
  if (!at || at.segment.entries.length === 1) return null;
  return {
    operation_type: 'move_entry',
    payload: {
      entry_id: entryId,
      destination: { new_segment_id: newId('playlist_segment'), after_segment_id: at.segment.id },
    },
  };
}

/** To the end of another group. */
export function moveToGroup(entryId: string, segmentId: string): PlaylistOp {
  return {
    operation_type: 'move_entry',
    payload: { entry_id: entryId, destination: { segment_id: segmentId } },
  };
}

/** Entries by ID, in playlist order (not the order they were picked); gone ones skipped. */
function inOrder(content: PlaylistContent, entryIds: Iterable<string>) {
  const wanted = new Set(entryIds);
  return content.segments.flatMap((segment) =>
    segment.entries.filter((e) => wanted.has(e.id)).map((entry) => ({ entry, segment }))
  );
}

/** Removes entries; a segment left empty goes with them, as it does one at a time. */
export function removeEntries(content: PlaylistContent, entryIds: Iterable<string>): PlaylistOp[] {
  return inOrder(content, entryIds).map(({ entry }) => ({
    operation_type: 'delete_entry',
    payload: { entry_id: entry.id },
  }));
}

/**
 * To the end of a group, together and in playlist order (those already in it too,
 * so the selection ends up as a run). Nothing when it already ends with them.
 */
export function moveEntriesToGroup(
  content: PlaylistContent,
  entryIds: Iterable<string>,
  segmentId: string
): PlaylistOp[] {
  const target = content.segments.find((s) => s.id === segmentId);
  const picked = inOrder(content, entryIds).map(({ entry }) => entry.id);
  if (!target || !picked.length) return [];
  const tail = target.entries.slice(-picked.length).map((e) => e.id);
  if (tail.length === picked.length && tail.every((id, i) => id === picked[i])) return [];
  return picked.map((id) => moveToGroup(id, segmentId));
}

/**
 * Into a group of their own, in playlist order, where the first of them was: before
 * its segment if it led it, else right after it (the API can't split a segment in
 * place). Nothing when they're a whole segment already.
 */
export function groupEntries(
  content: PlaylistContent,
  entryIds: Iterable<string>,
  newId: NewId = newTypeId
): PlaylistOp[] {
  const picked = inOrder(content, entryIds);
  if (!picked.length) return [];
  const [{ entry: first, segment }] = picked;
  if (picked.every((p) => p.segment.id === segment.id) && picked.length === segment.entries.length)
    return [];
  const id = newId('playlist_segment');
  const leads = segment.entries[0].id === first.id;
  return [
    {
      operation_type: 'move_entry',
      payload: {
        entry_id: first.id,
        destination: leads
          ? { new_segment_id: id, before_segment_id: segment.id }
          : { new_segment_id: id, after_segment_id: segment.id },
      },
    },
    ...picked.slice(1).map(({ entry }) => moveToGroup(entry.id, id)),
  ];
}

/**
 * Saves edited prose for its owner. Clearing a track's note or a section's
 * comment removes it; clearing a text block removes the block (a text entry
 * can't be empty, and a segment of prose alone goes when its prose does).
 * Null when nothing changed.
 */
export function saveProse(
  content: PlaylistContent,
  owner: ProseOwner,
  text: string
): PlaylistOp | null {
  const value = normalizeText(text);
  switch (owner.kind) {
    case 'playlist':
      return value === content.description
        ? null
        : { operation_type: 'update_metadata', payload: { description: value ?? null } };
    case 'segment':
      return segmentProse(content, owner.id, value);
    case 'note': {
      const found = findEntry(content, owner.id);
      if (!found || found.entry.description === value) return null;
      return {
        operation_type: 'update_entry',
        payload: { entry_id: owner.id, description: value ?? null },
      };
    }
    case 'text': {
      // A prose-only segment's text, or a text entry's.
      if (content.segments.some((s) => s.id === owner.id))
        return segmentProse(content, owner.id, value);
      const found = findEntry(content, owner.id);
      if (!found || found.entry.description === value) return null;
      return value
        ? { operation_type: 'update_entry', payload: { entry_id: owner.id, description: value } }
        : { operation_type: 'delete_entry', payload: { entry_id: owner.id } };
    }
  }
}

function segmentProse(
  content: PlaylistContent,
  segmentId: string,
  value: string | undefined
): PlaylistOp | null {
  const segment = content.segments.find((s) => s.id === segmentId);
  if (!segment || segment.description === value) return null;
  return {
    operation_type: 'update_segment',
    payload: { segment_id: segmentId, description: value ?? null },
  };
}

/** Removes a text block: a text entry, or a segment of prose alone. */
export function removeText(content: PlaylistContent, id: string): PlaylistOp {
  return content.segments.some((s) => s.id === id)
    ? { operation_type: 'delete_segment', payload: { segment_id: id } }
    : { operation_type: 'delete_entry', payload: { entry_id: id } };
}

/**
 * New text at a gap, between `before` (the last entry or segment above, if any)
 * and the rows below. Inside a segment it's a text entry there; between
 * segments, a segment of prose alone.
 */
export function insertText(
  content: PlaylistContent,
  gap: {
    above?: { id: string; segmentId: string };
    below?: { segmentId: string };
    /** A seam in a group, or at its end (into it): into that group, after the entry above (or at its end). */
    into?: string;
  },
  text: string,
  newId: NewId = newTypeId
): PlaylistOp | null {
  const value = normalizeText(text);
  if (!value) return null;
  const { above, below, into } = gap;
  if (into) {
    const after = above && above.segmentId === into && above.id !== into ? above.id : undefined;
    return {
      operation_type: 'insert_entries',
      payload: {
        segment_id: into,
        entries: [{ entry_id: newId('playlist_entry'), description: value }],
        ...(after && { after_entry_id: after }),
      },
    };
  }
  if (above && below && above.segmentId === below.segmentId && above.id !== above.segmentId) {
    return {
      operation_type: 'insert_entries',
      payload: {
        segment_id: above.segmentId,
        entries: [{ entry_id: newId('playlist_entry'), description: value }],
        after_entry_id: above.id,
      },
    };
  }
  return {
    operation_type: 'insert_segment',
    payload: {
      segment_id: newId('playlist_segment'),
      entries: [],
      description: value,
      ...(above
        ? { after_segment_id: above.segmentId }
        : below
          ? { before_segment_id: below.segmentId }
          : {}),
    },
  };
}

/**
 * Whether an owner's prose still has somewhere to live: the playlist, a segment,
 * or an entry that's still there. (A loose group's new intro is its segment's.)
 */
export function hasProseOwner(content: PlaylistContent, owner: ProseOwner): boolean {
  return (
    owner.kind === 'playlist' ||
    content.segments.some((s) => s.id === owner.id) ||
    (owner.kind !== 'segment' && findEntry(content, owner.id) !== undefined)
  );
}

/** The text as written, for the prose an owner has: what its editor opens with. */
export function sourceOf(content: PlaylistContent, owner: ProseOwner): string {
  switch (owner.kind) {
    case 'playlist':
      return content.description ?? '';
    case 'segment':
      return content.segments.find((s) => s.id === owner.id)?.description ?? '';
    case 'text':
    case 'note': {
      const segment = content.segments.find((s) => s.id === owner.id);
      if (segment) return segment.description ?? '';
      return findEntry(content, owner.id)?.entry.description ?? '';
    }
  }
}

/**
 * Tracks after `after` (an entry, or a segment of prose alone; '' for the start,
 * null for the end),
 * like insertText: between two of a group's entries they join it there, as they do
 * at its end when it's `into` that group (a seam inside its bottom edge); anywhere
 * else they're a group of their own, after the segment `after` is in, so a lone
 * track added stays lone. Tracks added together are one segment (a run stays
 * together under shuffle). If `after` is gone, they go at the end.
 */
export function insertTracks(
  content: PlaylistContent,
  after: string | null,
  trackIds: readonly string[],
  newId: NewId = newTypeId,
  into?: string
): PlaylistOp | null {
  if (!trackIds.length) return null;
  const entries = trackIds.map((track_id) => ({ entry_id: newId('playlist_entry'), track_id }));
  // At the very start (the seam above the first row): first, on its own.
  const first = content.segments[0]?.id;
  if (after === '')
    return {
      operation_type: 'insert_segment',
      payload: {
        segment_id: newId('playlist_segment'),
        entries,
        ...(first && { before_segment_id: first }),
      },
    };
  const segment =
    after === null
      ? undefined
      : content.segments.find((s) => s.id === after || s.entries.some((e) => e.id === after));
  const at = segment?.entries.findIndex((e) => e.id === after) ?? -1;
  const lastAt = segment ? segment.entries.length - 1 : -1;
  if (segment && after !== null && at >= 0 && (at < lastAt || segment.id === into))
    return {
      operation_type: 'insert_entries',
      payload: { segment_id: segment.id, entries, after_entry_id: after },
    };
  const last = (segment ?? content.segments.at(-1))?.id;
  return {
    operation_type: 'insert_segment',
    payload: {
      segment_id: newId('playlist_segment'),
      entries,
      ...(last && { after_segment_id: last }),
    },
  };
}

/** A whole segment (a section or group) one place up or down among segments; null at an end. */
export function moveSegmentBy(
  content: PlaylistContent,
  segmentId: string,
  direction: -1 | 1
): PlaylistOp | null {
  const i = content.segments.findIndex((s) => s.id === segmentId);
  const neighbor = content.segments[i + direction];
  if (i < 0 || !neighbor) return null;
  return {
    operation_type: 'move_segment',
    payload:
      direction < 0
        ? { segment_id: segmentId, before_segment_id: neighbor.id }
        : { segment_id: segmentId, after_segment_id: neighbor.id },
  };
}

// ---- Ranges (docs/playlist-ranges.md) ----------------------------------------
// Chapters, skips and replays aren't stored: they're neighbouring entries of one
// track, and how their ranges meet says which. These make and undo them, each
// as one edit (the store sends an edit's operations in one batch, which the
// server applies whole), so neither side of a seam is ever saved alone.

/** The shortest range the server takes (RelistenApi PlaylistValidation.MinimumRangeMs). */
const MIN_RANGE_MS = 5000;

/** A track entry's range in ms: absent ends are the file's (end: its length, if known). */
function rangeMs(entry: { startMs?: number; endMs?: number }, durationMs?: number) {
  return { start: entry.startMs ?? 0, end: entry.endMs ?? durationMs };
}

/**
 * Splits a track entry at `atMs` into the file: it ends there, and a new entry of
 * the same track, in the same segment right after it, plays on from there to
 * where it ended. Null if either side would be under 5 s (or `atMs` is outside
 * the range, or the entry isn't a track).
 */
export function splitAt(
  content: PlaylistContent,
  entryId: string,
  atMs: number,
  durationMs?: number,
  newId: NewId = newTypeId
): PlaylistOp[] | null {
  return cutOut(content, entryId, atMs, atMs, durationMs, newId);
}

/**
 * Cuts `fromMs`–`toMs` out of a track entry: it ends at `fromMs`, and a new entry
 * of the same track, right after it, plays from `toMs` to where it ended. Null if
 * the cut isn't inside the range or leaves either side under 5 s.
 */
export function cutOut(
  content: PlaylistContent,
  entryId: string,
  fromMs: number,
  toMs: number,
  durationMs?: number,
  newId: NewId = newTypeId
): PlaylistOp[] | null {
  const found = findEntry(content, entryId);
  const trackId = found?.entry.trackId;
  if (!found || !trackId || toMs < fromMs) return null;
  const { entry, segment } = found;
  const { start, end } = rangeMs(entry, durationMs);
  if (fromMs - start < MIN_RANGE_MS) return null;
  if (end !== undefined && end - toMs < MIN_RANGE_MS) return null;
  const from = Math.round(fromMs);
  const to = Math.round(toMs);
  return [
    { operation_type: 'update_entry', payload: { entry_id: entry.id, end_ms: from } },
    {
      operation_type: 'insert_entries',
      payload: {
        segment_id: segment.id,
        after_entry_id: entry.id,
        entries: [
          {
            entry_id: newId('playlist_entry'),
            track_id: trackId,
            start_ms: to,
            ...(entry.endMs !== undefined && { end_ms: entry.endMs }),
          },
        ],
      },
    },
  ];
}

/** How a track entry meets the next track entry of its segment, when that's the same track. */
export type Join = { next: string; kind: 'seam' | 'skip' | 'replay' };

/**
 * The next track entry in `entryId`'s segment (text between them doesn't count),
 * if it plays the same track, and how their ranges meet there: a seam (they
 * meet), a skip (a gap) or a replay (they overlap). Null otherwise.
 */
export function joinAfter(content: PlaylistContent, entryId: string): Join | null {
  const found = findEntry(content, entryId);
  if (!found?.entry.trackId) return null;
  const next = found.segment.entries.slice(found.entryIndex + 1).find((e) => e.trackId !== null);
  if (!next || next.trackId !== found.entry.trackId || found.entry.endMs === undefined) return null;
  const end = found.entry.endMs;
  const start = next.startMs ?? 0;
  return { next: next.id, kind: end === start ? 'seam' : end < start ? 'skip' : 'replay' };
}

/**
 * Joins a track entry with the next one of the same track (Merge, at a seam;
 * Restore Skipped Part, at a skip): it plays on to where the next one ended,
 * and the next one goes, its note added to this one's so nothing written is
 * lost. Null when there's nothing to join (see joinAfter) or at a replay, where
 * one range can't play both.
 */
export function joinNext(content: PlaylistContent, entryId: string): PlaylistOp[] | null {
  const join = joinAfter(content, entryId);
  const entry = findEntry(content, entryId)?.entry;
  const next = join && findEntry(content, join.next)?.entry;
  if (!join || join.kind === 'replay' || !entry || !next) return null;
  const notes = [entry.description, next.description].filter(Boolean).join('\n\n');
  return [
    {
      operation_type: 'update_entry',
      payload: {
        entry_id: entry.id,
        end_ms: next.endMs ?? null,
        ...(next.description && { description: notes }),
      },
    },
    { operation_type: 'delete_entry', payload: { entry_id: next.id } },
  ];
}
