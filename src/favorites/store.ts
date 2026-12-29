// The listener's favorites in the browser (docs/favorites.md): what the server
// has acknowledged, plus an outbox of changes on their way. A heart shows its
// newest change at once; the outbox sends them in batches, one at a time, and
// the server's answers (and its change feed) decide what's acknowledged.
//
// One store per FavoritesProvider, never per module: the server renders for
// many listeners at once.

import {
  applyLibraryChanges,
  applyMutationResults,
  type FavoriteLibrary,
  type FavoriteMutationWire,
  type FavoriteSnapshotWire,
  type FavoriteTarget,
  librarySnapshot,
  targetKey,
} from '@/domain/favorites';
import { newTypeId } from '@/domain/typeid';
import { type FavoritesTransport, FavoriteSyncError } from './transport';

type Change = {
  mutationId: string;
  target: FavoriteTarget;
  present: boolean;
  /** The ID a new favorite is created under (the server may answer with another's). Unused for a removal. */
  favoriteId: string;
};

/**
 * One target's changes on their way. `sent` went out (or is going): it's sent
 * again as it was until the server answers, so a retry is idempotent. `next`
 * hasn't gone yet, so a toggle replaces it.
 */
type Outgoing = { sent?: Change; next?: Change };

export type FavoritesStatus =
  /** The snapshot is on its way. */
  | 'loading'
  | 'ready'
  /** Signed out (the session ended), or the library couldn't load: hearts hide. */
  | 'unavailable';

/** The most mutations in one batch (the server takes 500). */
const BATCH = 100;
/** How long a pull on focus waits after the last one. */
const PULL_INTERVAL_MS = 15_000;
const RETRY_MS = [2_000, 5_000, 15_000, 30_000];

export type FavoritesStore = ReturnType<typeof createFavoritesStore>;

export function createFavoritesStore({
  snapshot,
  transport,
  onWritten,
  onRefused,
}: {
  /** The server's snapshot (rendered with the page), or null if it couldn't be read. */
  snapshot: Promise<FavoriteSnapshotWire | null>;
  transport: FavoritesTransport;
  /** After the server takes a batch: pages cached from before are stale. */
  onWritten?: () => void;
  /** A change the server refused, now undone on screen. */
  onRefused?: (target: FavoriteTarget, present: boolean, detail?: string) => void;
}) {
  let library: FavoriteLibrary | null = null;
  let status: FavoritesStatus = 'loading';
  const outbox = new Map<string, Outgoing>();
  const listeners = new Set<() => void>();
  let sending = false;
  let pulling: Promise<void> | null = null;
  let lastPull = 0;
  let retries = 0;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;
  /** After a refusal that named no mutation, send one at a time to find it. */
  let isolate = false;

  const notify = () => {
    for (const listener of listeners) listener();
  };

  // Wrapped: the snapshot comes from the server render as React's own thenable,
  // whose then() returns nothing rather than a new promise.
  const ready = Promise.resolve(snapshot).then(
    (s) => {
      if (s) {
        library = librarySnapshot(s);
        status = 'ready';
      } else status = 'unavailable';
    },
    () => {
      status = 'unavailable';
    }
  );

  function acknowledged(key: string): boolean {
    return library?.favorites.get(key)?.present ?? false;
  }

  function isFavorite(target: FavoriteTarget): boolean {
    const key = targetKey(target);
    const outgoing = outbox.get(key);
    const change = outgoing?.next ?? outgoing?.sent;
    return change ? change.present : acknowledged(key);
  }

  function signOut() {
    status = 'unavailable';
    outbox.clear();
    clearTimeout(retryTimer);
    notify();
  }

  /** Sets each target to `present`. Targets already there are left alone. */
  function setFavorite(targets: FavoriteTarget[], present: boolean) {
    if (status !== 'ready') return;
    let changed = false;
    for (const target of targets) {
      if (isFavorite(target) === present) continue;
      changed = true;
      const key = targetKey(target);
      const outgoing = outbox.get(key) ?? {};
      // Back to what's on its way (or acknowledged): nothing more to send.
      const base = outgoing.sent ? outgoing.sent.present : acknowledged(key);
      if (base === present) outgoing.next = undefined;
      else
        outgoing.next = {
          mutationId: newTypeId('mutation'),
          target,
          present,
          favoriteId: newTypeId('favorite'),
        };
      if (outgoing.sent || outgoing.next) outbox.set(key, outgoing);
      else outbox.delete(key);
    }
    if (!changed) return;
    notify();
    void send();
  }

  const wire = (c: Change): FavoriteMutationWire =>
    c.present
      ? {
          mutation_id: c.mutationId,
          target: c.target,
          desired_state: 'favorite',
          favorite_id: c.favoriteId,
        }
      : { mutation_id: c.mutationId, target: c.target, desired_state: 'not_favorite' };

  /** The next batch: changes already sent first (to finish them), then new ones. */
  function nextBatch(): Change[] {
    const size = isolate ? 1 : BATCH;
    const batch: Change[] = [];
    for (const outgoing of outbox.values()) {
      if (batch.length >= size) break;
      if (!outgoing.sent && outgoing.next) {
        outgoing.sent = outgoing.next;
        outgoing.next = undefined;
      }
      if (outgoing.sent) batch.push(outgoing.sent);
    }
    return batch;
  }

  /** Drops a refused change: the heart goes back to what's acknowledged (or the next change). */
  function refuse(change: Change, detail?: string) {
    const key = targetKey(change.target);
    const outgoing = outbox.get(key);
    if (!outgoing || outgoing.sent?.mutationId !== change.mutationId) return;
    outgoing.sent = undefined;
    if (!outgoing.next) outbox.delete(key);
    onRefused?.(change.target, change.present, detail);
  }

  async function send(): Promise<void> {
    if (sending || status !== 'ready') return;
    const batch = nextBatch();
    if (batch.length === 0) {
      isolate = false;
      return;
    }
    sending = true;
    clearTimeout(retryTimer);
    try {
      const response = await transport.mutate(batch.map(wire));
      if (status !== 'ready' || !library) return;
      library = applyMutationResults(library, response);
      for (const change of batch) {
        const key = targetKey(change.target);
        const outgoing = outbox.get(key);
        if (outgoing?.sent?.mutationId !== change.mutationId) continue;
        outgoing.sent = undefined;
        if (!outgoing.next) outbox.delete(key);
      }
      retries = 0;
      notify();
      onWritten?.();
    } catch (err) {
      if (!(err instanceof FavoriteSyncError) || err.kind === 'unavailable') {
        // Kept as sent: the retry is the same batch, so the server applies it once.
        retryTimer = setTimeout(
          () => void send(),
          RETRY_MS[Math.min(retries++, RETRY_MS.length - 1)]
        );
        return;
      }
      if (err.kind === 'signed-out') return signOut();
      // A refusal: drop what it names, or the lone mutation; else find it one at a time.
      const named = batch.filter((c) => err.mutationIds.includes(c.mutationId));
      if (named.length > 0 || batch.length === 1) {
        for (const change of named.length > 0 ? named : batch) refuse(change, err.detail);
      } else isolate = true;
      notify();
    } finally {
      sending = false;
    }
    if (status !== 'ready') return;
    if ([...outbox.values()].some((o) => o.sent || o.next)) void send();
    else void pull(true);
  }

  async function pullOnce() {
    for (;;) {
      if (!library) return;
      let page;
      try {
        page = await transport.changes(library.cursor);
      } catch (err) {
        if (err instanceof FavoriteSyncError && err.kind === 'cursor-expired') {
          library = librarySnapshot(await transport.snapshot());
          return;
        }
        throw err;
      }
      // Applied to the library as it is now: a batch's answer may have landed
      // meanwhile, and each row's revision decides which is newer.
      if (!library) return;
      const next = applyLibraryChanges(library, page);
      if (next === 'resnapshot') {
        library = librarySnapshot(await transport.snapshot());
        return;
      }
      library = next;
      if (!page.has_more) return;
    }
  }

  /** Reads what changed elsewhere (another device, another tab). `force` skips the interval. */
  function pull(force = false): Promise<void> {
    if (status !== 'ready' || pulling) return pulling ?? Promise.resolve();
    if (!force && Date.now() - lastPull < PULL_INTERVAL_MS) return Promise.resolve();
    lastPull = Date.now();
    pulling = pullOnce()
      .catch((err) => {
        if (err instanceof FavoriteSyncError && err.kind === 'signed-out') signOut();
        // Anything else: the next focus tries again.
      })
      .finally(() => {
        pulling = null;
        notify();
      });
    return pulling;
  }

  const hasUnsent = () => outbox.size > 0;

  /** Pulls on focus and when back online, and warns before closing with changes unsent. Returns its cleanup. */
  function connect(): () => void {
    const onVisible = () => document.visibilityState === 'visible' && void pull();
    const onOnline = () => {
      retries = 0;
      void send();
      void pull(true);
    };
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (hasUnsent()) event.preventDefault();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', onOnline);
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('beforeunload', onBeforeUnload);
      clearTimeout(retryTimer);
    };
  }

  return {
    /** Settles once the snapshot is in (or couldn't be read). */
    ready,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    status: () => status,
    isFavorite,
    setFavorite,
    connect,
  };
}
