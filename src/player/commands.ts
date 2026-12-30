// ---------------------------------------------------------------------------
// What the UI calls to change playback. Queue changes go to the player
// machine (the engine follows); transport (play, pause, seek) goes to the
// engine directly. Components don't touch gapless or the actors.
// ---------------------------------------------------------------------------

import { href } from '@timber-js/app/routes';
import { DEFAULT_CROSSFADE_MS, type PlaylistContent } from '@/domain/playlists';
import { showContext, type PlayableTape, type ShowInfo } from './queue/items';
import { nextUpKey, type QueueContext, type QueueItem } from './queue/model';
import { loadShowQueue } from './showQueueAction';
import { browserRefusesAutoplay, canAutoplay } from './autoplay';
import { followCurrent, getEngine, playbackActor, playerActor, startPlayback } from './runtime';
import { showPlayPrompt } from './toasts';

/**
 * Bumped by every command that starts something playing (a context, an entry).
 * A load that sees it change while awaiting was superseded by the listener; a
 * saved queue restoring (or a track ending) doesn't bump it.
 */
let playIntent = 0;

/**
 * Play a tape from one of its tracks (a show page, or an embed). Next up is
 * kept. The track that's already current is left as it is (playing or paused).
 *
 * This is the one path a page load takes (the URL means "play this"), so it
 * plays only after the visitor has interacted with the page (canAutoplay);
 * otherwise it queues the tape paused, fetches no audio, and prompts.
 */
export function playShow({
  show,
  source,
  artistSlug,
  artistName,
  trackSlug,
  trackSlugs,
  play = true,
  startTime,
}: {
  show: ShowInfo;
  source: PlayableTape;
  artistSlug: string;
  artistName: string;
  trackSlug?: string;
  trackSlugs?: readonly string[];
  play?: boolean;
  /** Seconds into the track (a `?t=` link). */
  startTime?: number;
}): void {
  const ctx = showContext({ show, source, artistSlug, artistName, trackSlugs });
  const start = ctx.items.find((i) => i.trackSlug === trackSlug) ?? ctx.items[0];
  if (!start) return;
  // This track is already current: the URL names what's playing (it followed
  // playback, or the listener opened the playing track). Keep the queue as it
  // is. Rebuilding the context would undo the listener's removes and moves,
  // and a Next up entry would be swapped for its context copy, moving the
  // cursor and skipping tracks.
  //
  // Playback is left alone too: this runs again whenever the URL follows
  // playback (a skip or a remove while paused mustn't resume), and the
  // search params lag a render behind the path, so a `?t=` from the link
  // that started playback would seek the next track.
  const current = playerActor.getSnapshot().context.queue.current;
  const alreadyCurrent =
    current?.item.trackId === start.trackId && current.item.sourceId === start.sourceId;
  if (alreadyCurrent) return;
  // The entry isn't loaded yet: start it at `startTime` when the engine makes it current.
  if (startTime && startTime > 0) getEngine()?.startAt(start.key, startTime);
  playIntent++;
  playerActor.send({ type: 'PLAY_CONTEXT', ctx, startKey: start.key });
  if (play) startFromPageLoad();
}

/**
 * Start what a page load queued: only after the visitor has interacted with
 * the page (canAutoplay); otherwise it stays paused, fetches no audio, and prompts.
 */
function startFromPageLoad(): void {
  if (!canAutoplay()) showPlayPrompt({ blockedByBrowser: false, playNow: startPlayback });
  // The browser has said no already: prompt without an attempt, so nothing downloads.
  else if (browserRefusesAutoplay())
    showPlayPrompt({ blockedByBrowser: true, playNow: startPlayback });
  else startPlayback();
}

/**
 * Play a song page's visible performances, in table order, from one of them.
 * Tracks already in the queue keep their keys, so their loaded audio is kept.
 */
export function playSongRows({
  items,
  label,
  href,
  playlistId,
  playlist,
  crossfade,
  startKey,
  startTime,
  fromLink = false,
}: {
  items: QueueItem[];
  label: string;
  /** The page they're on (QueueContext.href). */
  href?: string;
  /** The playlist (`playlist_…`, own or public) the rows are: its edits reach the queue. */
  playlist?: string;
  /** The public playlist the rows are (QueueContext.playlistId). */
  playlistId?: string;
  /** The rows are a playlist's: its crossfade, in seconds (QueueContext.crossfade). */
  crossfade?: number;
  startKey: string;
  /** Seconds into the start entry (a playlist's timestamp link). */
  startTime?: number;
  /**
   * A page load's link (`?entry=&t=`), not a click: the entry already current
   * is left as it is, and playback waits for the visitor as playShow's does.
   */
  fromLink?: boolean;
}): void {
  const start = items.find((i) => i.key === startKey);
  if (!start) return;
  if (fromLink && playerActor.getSnapshot().context.queue.current?.key === startKey) return;
  // The entry isn't loaded yet: start it at `startTime` when the engine makes it current.
  if (startTime && startTime > 0) getEngine()?.startAt(start.key, startTime);
  const ctx = {
    label,
    items,
    ...(href && { href }),
    ...(playlistId && { playlistId }),
    ...(crossfade !== undefined && { crossfade }),
    // A playlist's rows: which playlist, and the entries it had, for refreshPlaylist.
    ...(playlist && { playlist, entryIds: items.flatMap((i) => i.entryId ?? []) }),
  };
  playIntent++;
  playerActor.send({ type: 'PLAY_CONTEXT', ctx, startKey: start.key });
  if (fromLink) startFromPageLoad();
  else startPlayback();
}

/**
 * A playlist changed (the editor's draft store calls this on every change: an
 * edit, an undo, a save coming back): its entries in the queue take their new
 * ranges, and a context played from it takes its new shape and crossfade
 * (refreshPlaylist). From its content alone, so no component has to watch it.
 */
export function refreshPlaylistQueue(content: PlaylistContent): void {
  const entries = content.segments.flatMap((s) =>
    s.entries.flatMap((e) =>
      e.trackId
        ? [
            {
              entryId: e.id,
              trackId: e.trackId,
              ...(e.startMs !== undefined && { start: e.startMs / 1000 }),
              ...(e.endMs !== undefined && { end: e.endMs / 1000 }),
            },
          ]
        : []
    )
  );
  playerActor.send({
    type: 'REFRESH_PLAYLIST',
    playlist: content.playlistId,
    entries,
    crossfade: (content.crossfadeMs ?? DEFAULT_CROSSFADE_MS) / 1000,
  });
}

/**
 * Play a trimmed playlist entry's whole track, on its own (Play Full Track). It's
 * keyed by its track, as a song page's row is, so gapless loads it afresh
 * rather than keeping the entry's clip.
 */
export function playFullTrack(item: QueueItem): void {
  // Not the entry any more: its range, credit and link to the playlist go.
  const { start: _start, end: _end, playlistId: _playlistId, entryId: _entryId, ...rest } = item;
  const whole: QueueItem = { ...rest, key: item.trackId };
  playSongRows({ items: [whole], label: item.title, startKey: whole.key });
}

/**
 * Play a track a track list shows, from the tape the list holds. The URL
 * follows: on the show's pages that is the whole effect of the click, even
 * when the track is already current (playShow leaves it alone).
 */
export function playFromTrackList(args: Parameters<typeof playShow>[0]): void {
  playShow(args);
  followCurrent();
}

/**
 * Give Next up entries keys of their own (the same track can also be in the
 * context), and the public playlist they were added from, if any: their plays
 * count for it (playlistCredit).
 */
const asNextUp = (items: QueueItem[], playlistId?: string) =>
  items.map((item) => ({
    ...item,
    key: nextUpKey(item.trackId, newId()),
    ...(playlistId ? { playlistId } : {}),
  }));

const newId = () =>
  crypto.randomUUID?.() ?? `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;

/** Add to the front of Next up. `playlistId`: the public playlist whose page they're added from. */
export const playNext = (items: QueueItem[], playlistId?: string) =>
  playerActor.send({ type: 'PLAY_NEXT', items: asNextUp(items, playlistId) });

/** Add to the end of the queue (after the rest of the context). `playlistId`: as playNext's. */
export const addToQueue = (items: QueueItem[], playlistId?: string) =>
  playerActor.send({ type: 'ADD_TO_QUEUE', items: asNextUp(items, playlistId) });

/** Move an entry to just after another in the queue panel's list (null: the top); see move(). */
export const moveInQueue = (key: string, after: string | null) =>
  playerActor.send({ type: 'MOVE', key, after });

export const removeFromQueue = (key: string) => playerActor.send({ type: 'REMOVE', key });

/** Play an entry of the queue. */
export function jumpTo(key: string, play = true): void {
  playIntent++;
  playerActor.send({ type: 'GOTO', key });
  if (play) startPlayback();
}

/** Play a track of the playing context by its track id (an embed's track list). */
export function jumpToTrack(trackId: string, play = true): void {
  const item = playerActor
    .getSnapshot()
    .context.queue.context?.items.find((i) => i.trackId === trackId);
  if (item) jumpTo(item.key, play);
}

// ---- transport ------------------------------------------------------------------

export const play = startPlayback;
export const pause = () => getEngine()?.pause();
export const togglePlayPause = () => (getEngine()?.isPlaying ? pause() : startPlayback());
export const next = () => getEngine()?.next();
export const previous = () => getEngine()?.previous();
export const seek = (time: number) => getEngine()?.seek(time);

/** Set the volume (0–1): the playback actor, the engine and the saved value together. */
export function setVolume(volume: number): void {
  const v = Math.max(0, Math.min(1, volume));
  playbackActor.send({ type: 'VOLUME', volume: v });
  getEngine()?.setVolume(v);
  try {
    localStorage.volume = v;
  } catch {
    // Saving the volume is best-effort.
  }
}

// ---- whole playlists (a playlists table's rows) ------------------------------------

/** How long a playlist's queue may take before its Play fails. */
const PLAYLIST_LOAD_TIMEOUT_MS = 10_000;

/** The playlist load in flight; a newer Play aborts it. */
let playlistLoad: AbortController | null = null;

/**
 * Play a playlist from its first track, replacing the context (Next up stays).
 * Its queue comes from the playlist's GET route, within a timeout. A load is
 * dropped, not played, when it's superseded while loading: by another
 * playlist's Play (which aborts it) or by the listener playing something else.
 */
export async function playPlaylist(playlist: string): Promise<'played' | 'failed' | 'superseded'> {
  playlistLoad?.abort();
  const load = new AbortController();
  playlistLoad = load;
  const intent = ++playIntent;
  const superseded = () => load.signal.aborted || playIntent !== intent;
  try {
    // Superseded or slow: a stalled request fails after a while instead of spinning forever.
    const res = await fetch(href('/api/playlists/[playlist]/queue', { playlist }), {
      signal: AbortSignal.any([load.signal, AbortSignal.timeout(PLAYLIST_LOAD_TIMEOUT_MS)]),
    });
    if (superseded()) return 'superseded';
    if (!res.ok) return 'failed';
    const loaded = (await res.json()) as QueueContext;
    if (superseded()) return 'superseded';
    // The table's code or id: its page, for the player to link back to.
    const ctx: QueueContext = { ...loaded, href: href('/playlists/[playlist]', { playlist }) };
    const start = ctx.items[0];
    if (!start) return 'failed';
    playerActor.send({ type: 'PLAY_CONTEXT', ctx, startKey: start.key });
    startPlayback();
    return 'played';
  } catch {
    return superseded() ? 'superseded' : 'failed';
  } finally {
    if (playlistLoad === load) playlistLoad = null;
  }
}

// ---- whole shows (a shows table's rows) -----------------------------------------

/** The last few shows loaded, so a row's Play then Add to queue fetch once. */
const showQueues = new Map<string, Promise<QueueContext | null>>();
const SHOW_QUEUES_MAX = 20;

/** A show's tracks (its first tape). A failure isn't kept, so the next click retries. */
function showQueue(showId: string): Promise<QueueContext | null> {
  let ctx = showQueues.get(showId);
  if (!ctx) {
    ctx = loadShowQueue(showId).catch(() => null);
    showQueues.set(showId, ctx);
    const oldest = showQueues.keys().next().value;
    if (showQueues.size > SHOW_QUEUES_MAX && oldest) showQueues.delete(oldest);
    void ctx.then((c) => c || showQueues.delete(showId));
  }
  return ctx;
}

/** Play a show from its first track, replacing the context (Next up stays). False if it couldn't load. */
export async function playShowById(showId: string): Promise<boolean> {
  const ctx = await showQueue(showId);
  const start = ctx?.items[0];
  if (!ctx || !start) return false;
  playIntent++;
  playerActor.send({ type: 'PLAY_CONTEXT', ctx, startKey: start.key });
  startPlayback();
  return true;
}

/** A show's tracks (the tape its page opens on), to add to a playlist. */
export async function showTrackIds(showId: string): Promise<{ trackIds: string[] } | null> {
  const ctx = await showQueue(showId);
  return ctx?.items.length ? { trackIds: ctx.items.map((i) => i.trackId) } : null;
}

/** Play next / Add to queue for a whole show. False if it couldn't load. */

export async function queueShow(showId: string, where: 'next' | 'end'): Promise<boolean> {
  const ctx = await showQueue(showId);
  if (!ctx?.items.length) return false;
  (where === 'next' ? playNext : addToQueue)(ctx.items);
  return true;
}
