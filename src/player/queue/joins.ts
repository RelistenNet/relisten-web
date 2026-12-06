// ---------------------------------------------------------------------------
// How each entry joins the one before it: seamlessly, or with a crossfade.
//
// Every join fades unless it's seamless: unless the next entry plays on from
// exactly where the last one stopped. Inside a playlist's context the fade is
// the playlist's; elsewhere only a join trimmed on either side fades. It's
// decided on the play order (compose()), so shuffle and Play Next fade right.
// See docs/playlist-ranges.md.
// ---------------------------------------------------------------------------

import type { QueueContext, QueueItem } from './model';

/** Seconds: the fade at a trimmed join outside a playlist's context. */
export const DEFAULT_CROSSFADE = 4;

type Joined = Pick<
  QueueItem,
  'key' | 'trackId' | 'sourceId' | 'position' | 'start' | 'end' | 'duration' | 'entryId'
>;

/** Range ends come from whole milliseconds: equal to the millisecond is the same point. */
const sameTime = (a: number, b: number) => Math.abs(a - b) < 0.0005;

/**
 * `b` plays on from exactly where `a` stopped: the same track picking up at
 * `a`'s end (a chapter's seam), or the next track of the same tape with
 * neither side trimmed at the join (a segue, a jam across a track split).
 */
export function isSeamless(a: Joined, b: Joined): boolean {
  if (a.trackId === b.trackId) {
    return a.end !== undefined && b.start !== undefined && sameTime(a.end, b.start);
  }
  return (
    a.end === undefined &&
    b.start === undefined &&
    a.sourceId === b.sourceId &&
    a.position !== undefined &&
    b.position === a.position + 1
  );
}

/** Seconds the entry plays, if known. */
function clipLength(item: Joined): number | undefined {
  const end = item.end ?? item.duration;
  return end === undefined ? undefined : Math.max(0, end - (item.start ?? 0));
}

/** A fade takes at most half of either clip, so a short clip is never all fade. */
const maxFade = (item: Joined) => {
  const length = clipLength(item);
  return length === undefined ? Number.POSITIVE_INFINITY : length / 2;
};

/**
 * Seconds to crossfade into each entry of `list` (the play order) from the
 * entry before it; 0 is gapless. The first entry's is 0. Joins between two of
 * `context`'s entries fade by its `crossfade` when it's a playlist's.
 */
export function crossfades(
  list: readonly Joined[],
  context: Pick<QueueContext, 'items' | 'crossfade' | 'entryIds'> | null
): number[] {
  // The playlist's own entries, by entry id: not whatever else Add to Queue put
  // in its context. (A context saved before entry ids: its keys.)
  const entries = context?.entryIds ? new Set(context.entryIds) : null;
  const keys = new Set(context?.items.map((i) => i.key));
  const ofPlaylist = (item: Joined) =>
    context?.crossfade !== undefined &&
    (entries ? !!item.entryId && entries.has(item.entryId) : keys.has(item.key));
  return list.map((b, i) => {
    const a = list[i - 1];
    if (!a || isSeamless(a, b)) return 0;
    const inPlaylist = ofPlaylist(a) && ofPlaylist(b);
    const trimmed = a.end !== undefined || b.start !== undefined;
    const fade = inPlaylist ? (context?.crossfade ?? 0) : trimmed ? DEFAULT_CROSSFADE : 0;
    return Math.min(fade, maxFade(a), maxFade(b));
  });
}
