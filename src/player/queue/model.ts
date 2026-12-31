// ---------------------------------------------------------------------------
// The play queue's model: plain data and pure functions.
//
// The queue is the current entry, then "Next up" (added by the user, played
// first, in the order added, each dropped once playback moves past it), then
// the context (the show or song list playback came from).
//
// compose() flattens that into the one list gapless plays. Nothing here knows
// about gapless, React, storage or the network; see docs/play-queue.md.
// ---------------------------------------------------------------------------

/** One entry in the queue: enough to render and play it after a reload, with no request. */
export type QueueItem = {
  /**
   * Unique in the queue. A context entry's key is its trackId, so the same
   * track keeps its key (and gapless its loaded audio) when a page plays its
   * context again. A playlist can repeat a track, so its entries key by entry id.
   */
  key: string;
  trackId: string;
  sourceId: string;
  /** Set when that's known to be its show's top tape: the URL needn't name it. */
  topTape?: true;
  showId: string;
  artistSlug: string;
  artistName: string;
  /** YYYY-MM-DD */
  date: string;
  trackSlug: string;
  title: string;
  /** Seconds: the file's length. */
  duration?: number;
  /** 1-based, within its tape: which track plays seamlessly after it (see joins.ts). */
  position?: number;
  /**
   * A playlist entry's range, in seconds into the file: it plays from `start`
   * (else the file's start) to `end` (else the file's end). Times everywhere
   * outside the engine are file times, never clip times. docs/playlist-ranges.md.
   */
  start?: number;
  end?: number;
  /**
   * The playlist entry it came from (`playlist_entry_…`), when it did: kept
   * through Play Next and Add to Queue (which give it a new key), so an edit to
   * the playlist reaches it (refreshPlaylist).
   */
  entryId?: string;
  venue?: string;
  /** The file, as the API gives it (proxied when played; see proxyStreamUrl). */
  mp3Url: string;
  /**
   * Added by the listener (Play Next, Add to Queue) from a public playlist's
   * page: the playlist (`playlist_…`) its play counts for. See playlistCredit.
   */
  playlistId?: string;
};

export type QueueContext = {
  /** e.g. "Grateful Dead · 1977-05-08" */
  label: string;
  /**
   * A playlist's page (by its share code, or for its creator its id): the
   * player and queue link back to it. Other contexts link to the browse view.
   * Absent in queues saved before it existed.
   */
  href?: string;
  items: QueueItem[];
  /**
   * The public playlist the context was played from (its `playlist_…` id): its
   * entries' plays are credited to it, its creator's included. Unset for every
   * other context: a private playlist, and plays started in the editor.
   */
  playlistId?: string;
  /**
   * Set for a playlist's context (own or public): seconds to crossfade between
   * its entries where they don't join seamlessly; 0 is off. See joins.ts.
   */
  crossfade?: number;
  /**
   * The playlist (`playlist_…`, own or public) the context was played from: its
   * edits change the context's shape (refreshPlaylist); no other playlist's do.
   */
  playlist?: string;
  /**
   * A playlist's context: every entry the playlist had when the queue last took
   * it in (refreshPlaylist), so an entry new to the playlist is told apart from
   * one the listener removed from the queue.
   */
  entryIds?: string[];
};

export type QueueState = {
  context: QueueContext | null;
  /** Added by the user and not yet played, in play order. */
  upNext: QueueItem[];
  /** The entry playing (or paused on). A Next up entry lives only here once it's current. */
  current: { key: string; from: 'context' | 'upNext'; item: QueueItem } | null;
  /** The context entry playback continues after (the last context entry that was current). */
  cursor: string | null;
};

export const emptyQueue: QueueState = {
  context: null,
  upNext: [],
  current: null,
  cursor: null,
};

/**
 * The public playlist a play of `key` (the current entry) counts for: the one
 * it came from. A playlist's own entry, playing from its context, counts for
 * the context's playlist (none once another context replaced it). An entry the
 * listener added (Play Next, Add to Queue: a Next up key, even once Add to Queue
 * has appended it to the context) counts for the playlist whose page it was
 * added from, if any; a track queued from anywhere else counts for none.
 */
export function playlistCredit(state: QueueState, key: string): string | undefined {
  const { current, context } = state;
  if (current?.key !== key) return undefined;
  if (isNextUpKey(key)) return current.item.playlistId;
  return current.from === 'context' ? context?.playlistId : undefined;
}

/**
 * Whether the current entry is its context's own: playing from the context and
 * not one the listener added (Play Next, Add to Queue keep a Next up key even
 * once appended). What the player shows as playing from a playlist, by the same
 * rule as playlistCredit.
 */
export function playingFromContext(state: QueueState): boolean {
  const { current } = state;
  return !!current && current.from === 'context' && !isNextUpKey(current.key);
}

/**
 * The full list for gapless: context history, the current entry, Next up,
 * then the rest of the context. History stays so previous() works.
 */
export function compose(state: QueueState): QueueItem[] {
  const order = state.context?.items ?? [];
  const { current, upNext } = state;
  if (!current) return [...order, ...upNext];

  if (current.from === 'context') {
    const i = order.findIndex((item) => item.key === current.key);
    if (i !== -1) return [...order.slice(0, i + 1), ...upNext, ...order.slice(i + 1)];
  }
  // From Next up (or a context entry no longer in the context): after the cursor.
  const c = state.cursor ? order.findIndex((item) => item.key === state.cursor) : -1;
  return [...order.slice(0, c + 1), current.item, ...upNext, ...order.slice(c + 1)];
}

/**
 * Play a context from `startKey` (a key of one of `ctx.items`, else the
 * first). Next up is kept, except the start entry (moved there from a
 * context). Other items with a key already in the context, or in Next up,
 * are dropped: gapless needs unique keys.
 */
export function playContext(state: QueueState, ctx: QueueContext, startKey: string): QueueState {
  // The requested entry plays from the context even if it was moved into Next up.
  const upNext = ctx.items.some((i) => i.key === startKey)
    ? state.upNext.filter((i) => i.key !== startKey)
    : state.upNext;
  const seen = new Set(upNext.map((i) => i.key));
  const items: QueueItem[] = [];
  for (const item of ctx.items) {
    if (seen.has(item.key)) continue;
    seen.add(item.key);
    items.push(item);
  }
  const start = items.find((i) => i.key === startKey) ?? items[0];
  if (!start) return { ...state, upNext, context: { ...ctx, items }, cursor: null };
  return {
    ...state,
    upNext,
    context: { ...ctx, items },
    current: { key: start.key, from: 'context', item: start },
    cursor: start.key,
  };
}

/**
 * Make `key` current: what happens when gapless moves on by itself, or the
 * user picks an entry. A Next up entry drops the Next up entries before it
 * (as in Spotify); a context entry moves the cursor. The entry that was
 * current, if it came from Next up, is gone: it has been played.
 */
export function advanceTo(state: QueueState, key: string): QueueState {
  if (state.current?.key === key) return state;

  const u = state.upNext.findIndex((item) => item.key === key);
  if (u !== -1) {
    const item = state.upNext[u];
    return {
      ...state,
      current: { key, from: 'upNext', item },
      upNext: state.upNext.slice(u + 1),
    };
  }

  const item = state.context?.items.find((i) => i.key === key);
  if (item) return { ...state, current: { key, from: 'context', item }, cursor: key };

  return state;
}

/**
 * What the queue panel shows: the context before the cursor (already played),
 * now playing, Next up, then the rest of the context.
 */
export function queueView(state: QueueState) {
  const order = state.context?.items ?? [];
  const i = contextIndex(state);
  return {
    // Playing from Next up, the cursor entry has been played too.
    played: order.slice(0, state.current?.from === 'context' ? i : i + 1),
    current: state.current?.item ?? null,
    upNext: state.upNext,
    label: state.context?.label ?? null,
    rest: order.slice(i + 1),
  };
}

// ---- Next up -----------------------------------------------------------------

/**
 * Add to the front of Next up (Play next). Items need keys of their own, not
 * a trackId (the same track can be in the context too); see nextUpKey. Keys
 * already queued are skipped. With nothing current, the first becomes current.
 */
export function playNext(state: QueueState, items: QueueItem[]): QueueState {
  const fresh = unqueued(state, items);
  if (!fresh.length) return state;
  if (!state.current) {
    const [first, ...rest] = fresh;
    return {
      ...state,
      current: { key: first.key, from: 'upNext', item: first },
      upNext: [...rest, ...state.upNext],
    };
  }
  return { ...state, upNext: [...fresh, ...state.upNext] };
}

/**
 * Add to the end of the queue (Add to queue): after the rest of the context,
 * so they play once everything already queued has. They join the context, so
 * playing a new context replaces them. With no context they go to the end of
 * Next up; with nothing current, the first becomes current.
 */
export function addToQueue(state: QueueState, items: QueueItem[]): QueueState {
  const fresh = unqueued(state, items);
  if (!fresh.length) return state;
  if (!state.current) return playNext(state, fresh);
  const ctx = state.context;
  if (!ctx) return { ...state, upNext: [...state.upNext, ...fresh] };
  return { ...state, context: { ...ctx, items: [...ctx.items, ...fresh] } };
}

/**
 * Where the context continues from: the current entry, or (while Next up
 * plays) the cursor. -1 with neither.
 */
function contextIndex(state: QueueState): number {
  const order = state.context?.items ?? [];
  const after = state.current?.from === 'context' ? state.current.key : state.cursor;
  return after ? order.findIndex((item) => item.key === after) : -1;
}

/** The entries in the order the queue panel lists them. */
const listed = (state: QueueState): QueueItem[] => {
  const { played, current, upNext, rest } = queueView(state);
  return [...played, ...(current ? [current] : []), ...upNext, ...rest];
};

/**
 * Take a context entry out. Removing the cursor (while Next up plays) moves
 * it back to the entry before, so the context still continues from there.
 */
function withoutContextEntry(state: QueueState, key: string): QueueState {
  const ctx = state.context;
  const i = ctx ? ctx.items.findIndex((x) => x.key === key) : -1;
  if (!ctx || i === -1) return state;
  const cursor = state.cursor === key ? (ctx.items[i - 1]?.key ?? null) : state.cursor;
  return { ...state, cursor, context: { ...ctx, items: ctx.items.filter((x) => x.key !== key) } };
}

/**
 * Move an entry to just after `after` (null: the top) in the list the queue
 * panel shows: played, current, Next up, the rest. Dropped among Next up it
 * joins Next up; anywhere else it's a context entry. At the edge between the
 * two (just after the current entry, or just after the last Next up entry)
 * it stays in the list it was in. The current entry stays in the context,
 * and one playing from Next up doesn't move.
 */
export function move(state: QueueState, key: string, after: string | null): QueueState {
  if (after === key) return state;
  const { current } = state;
  const isCurrent = current?.key === key;
  if (isCurrent && current.from === 'upNext') return state;

  const inUpNext = state.upNext.some((i) => i.key === key);
  const item = inUpNext
    ? state.upNext.find((i) => i.key === key)
    : state.context?.items.find((i) => i.key === key);
  if (!item) return state;

  const rows = listed(state).filter((i) => i.key !== key);
  const a = after === null ? -1 : rows.findIndex((i) => i.key === after);
  if (after !== null && a === -1) return state;
  const above = rows[a];
  const below = rows[a + 1];
  const queued = (row?: QueueItem) => !!row && state.upNext.some((i) => i.key === row.key);
  const toUpNext =
    !isCurrent &&
    (queued(above) && queued(below)
      ? true
      : queued(above) || queued(below)
        ? inUpNext // the edge: stay put
        : false);

  if (toUpNext) {
    const upNext = state.upNext.filter((i) => i.key !== key);
    const at = queued(above) ? upNext.findIndex((i) => i.key === above.key) + 1 : 0;
    const base = inUpNext ? state : withoutContextEntry(state, key);
    return { ...base, upNext: [...upNext.slice(0, at), item, ...upNext.slice(at)] };
  }

  // Into the context, after the nearest context entry above (or the current one).
  const base = inUpNext
    ? { ...state, upNext: state.upNext.filter((i) => i.key !== key) }
    : withoutContextEntry(state, key);
  const items = base.context?.items ?? [];
  const anchor = rows
    .slice(0, a + 1)
    .reverse()
    .find((row) => items.some((i) => i.key === row.key));
  const at = anchor ? items.findIndex((i) => i.key === anchor.key) + 1 : 0;
  const ctx = base.context ?? { label: '', items: [] };
  const moved = {
    ...base,
    context: { ...ctx, items: [...items.slice(0, at), item, ...items.slice(at)] },
  };
  // The current entry is the cursor, and stays it wherever it goes. Moving the
  // cursor while Next up plays (a played entry) leaves the cursor on the entry
  // before it (withoutContextEntry), so the context continues from where it
  // was, and the moved entry plays again where it lands.
  return isCurrent ? { ...moved, cursor: key } : moved;
}

/**
 * Remove an entry. Removing the current one moves on to the entry after it
 * (or stops, with nothing after).
 */
export function remove(state: QueueState, key: string): QueueState {
  if (state.current?.key === key) {
    const list = compose(state);
    const next = list[list.findIndex((i) => i.key === key) + 1];
    const moved = next ? advanceTo(state, next.key) : { ...state, current: null };
    return withoutContextEntry(moved, key);
  }
  const upNext = state.upNext.filter((i) => i.key !== key);
  if (upNext.length !== state.upNext.length) return { ...state, upNext };
  return withoutContextEntry(state, key);
}

/** A Next up entry's key: unique, and never a context entry's (which is its trackId). */
export const nextUpKey = (trackId: string, id: string) => `next:${trackId}:${id}`;

/** Whether an entry was added by the listener (Play Next, Add to Queue) rather than a context's own. */
const isNextUpKey = (key: string) => key.startsWith('next:');

function unqueued(state: QueueState, items: QueueItem[]): QueueItem[] {
  const taken = new Set(compose(state).map((i) => i.key));
  return items.filter((i) => {
    if (taken.has(i.key)) return false;
    taken.add(i.key);
    return true;
  });
}

/** A playlist entry as the queue takes it in: its track, and its range in seconds into the file. */
export type PlaylistEntryRange = { entryId: string; trackId: string; start?: number; end?: number };

/**
 * The queue's copies of a playlist's entries brought up to date with the
 * playlist as it now is (`entries`: its track entries, in order; an edit, an
 * undo, a save coming back). It takes the playlist's content alone, not its
 * page's rows, so the draft store can call it on every change:
 *
 * - each of its entries takes its range now (as the queue plays it), wherever
 *   it is in the queue (the context, Next up, or playing; entry ids are
 *   unique, so an entry queued from it into another playlist's context too);
 * - if the context was played from it, the context takes its shape: an entry
 *   it no longer has leaves (unless it's playing; the cursor moves back to the
 *   entry before it), an entry new to it goes in after the entry before it in
 *   the playlist (unless the listener had removed it), and it takes its
 *   crossfade. A new entry is made from a queued copy of its track (a split's
 *   second part always has one); one whose track isn't in the queue (a track
 *   just added) joins the next time the playlist is played. The queue's own
 *   order is kept, and entries queued from elsewhere stay.
 *
 * The same state when nothing changed.
 */
export function refreshPlaylist(
  state: QueueState,
  playlist: string,
  entries: readonly PlaylistEntryRange[],
  crossfade?: number
): QueueState {
  const fresh = new Map(entries.map((e) => [e.entryId, e] as const));
  const withRange = (item: QueueItem, entry: PlaylistEntryRange): QueueItem => {
    const range = playableRange(entry.start, entry.end, item.duration);
    if (range.start === item.start && range.end === item.end) return item;
    const { start: _start, end: _end, ...rest } = item;
    return { ...rest, ...range };
  };
  const update = (item: QueueItem): QueueItem => {
    const now = item.entryId ? fresh.get(item.entryId) : undefined;
    return now ? withRange(item, now) : item;
  };
  const queued = [
    ...(state.context?.items ?? []),
    ...state.upNext,
    ...(state.current ? [state.current.item] : []),
  ];
  /** A new entry as a queue item, from a queued copy of its track; null without one. */
  const made = (entry: PlaylistEntryRange): QueueItem | null => {
    const like = queued.find((q) => q.trackId === entry.trackId);
    if (!like) return null;
    const {
      key: _key,
      entryId: _entryId,
      start: _start,
      end: _end,
      playlistId: _playlistId,
      ...track
    } = like;
    return withRange({ ...track, key: entry.entryId, entryId: entry.entryId }, entry);
  };

  let { context, cursor } = state;
  if (context) {
    const ours = context.playlist === playlist;
    // This playlist's entries the context holds (or held, when it last took it in).
    const known = new Set(ours ? (context.entryIds ?? []) : []);
    const gone = (i: QueueItem) =>
      ours &&
      !!i.entryId &&
      known.has(i.entryId) &&
      !fresh.has(i.entryId) &&
      i.key !== state.current?.key;
    let next: QueueItem[] = [];
    for (const item of context.items) {
      if (!gone(item)) next.push(update(item));
      // The cursor's entry went: the context carries on after the one before it.
      else if (cursor === item.key) cursor = next.at(-1)?.key ?? null;
    }
    if (ours) {
      entries.forEach((entry, at) => {
        if (known.has(entry.entryId) || next.some((n) => n.key === entry.entryId)) return;
        const item = made(entry);
        if (!item) return;
        const before = entries.slice(0, at).findLast((p) => next.some((n) => n.key === p.entryId));
        const index = before ? next.findIndex((n) => n.key === before.entryId) + 1 : 0;
        next = [...next.slice(0, index), item, ...next.slice(index)];
      });
    }
    // Known: what it has now, less what's waiting to join (it isn't in the queue yet).
    const entryIds = ours
      ? entries.flatMap((e) =>
          known.has(e.entryId) || next.some((n) => n.entryId === e.entryId) ? [e.entryId] : []
        )
      : context.entryIds;
    const same =
      next.length === context.items.length &&
      next.every((n, i) => n === context?.items[i]) &&
      (!ours || crossfade === undefined || crossfade === context.crossfade) &&
      (entryIds ?? []).join() === (context.entryIds ?? []).join();
    if (!same)
      context = {
        ...context,
        items: next,
        ...(entryIds && { entryIds }),
        ...(ours && crossfade !== undefined && { crossfade }),
      };
  }
  const upNext = state.upNext.map(update);
  const current = state.current && { ...state.current, item: update(state.current.item) };
  const unchanged =
    context === state.context &&
    cursor === state.cursor &&
    upNext.every((u, i) => u === state.upNext[i]) &&
    current?.item === state.current?.item;
  return unchanged ? state : { ...state, context, cursor, upNext, current };
}

/**
 * A range as the player takes it, in seconds: an end past the file's end plays
 * to the end, and a range that leaves nothing to play (the catalog's length
 * shorter than the server knew) plays the whole file rather than failing.
 * Everything that shows a range (lengths, the scrubber) uses this, so it shows
 * what plays.
 */
export function playableRange(
  start: number | undefined,
  end: number | undefined,
  duration: number | undefined
): { start?: number; end?: number } {
  const last = end !== undefined && duration !== undefined && end >= duration ? undefined : end;
  if (start !== undefined && (last ?? duration ?? Infinity) <= start) return {};
  return {
    ...(start !== undefined && start > 0 && { start }),
    ...(last !== undefined && { end: last }),
  };
}
