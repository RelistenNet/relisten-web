'use client';

import { use, useContext, useSyncExternalStore } from 'react';
import type { FavoriteTarget } from '@/domain/favorites';
import { FavoritesContext } from './FavoritesProvider';
import type { FavoritesStore } from './store';

const noop = () => () => {};

/**
 * The store once its snapshot is in, or null when there are no favorites to show
 * (signed out, or the library couldn't load). Suspends until then: call it
 * under a Suspense boundary of its own.
 */
export function useFavoritesStore(): FavoritesStore | null {
  const store = useContext(FavoritesContext);
  if (store) use(store.ready);
  const status = useSyncExternalStore(
    store?.subscribe ?? noop,
    () => store?.status(),
    () => store?.status()
  );
  return status === 'ready' ? store : null;
}

/** Whether any of `targets` is a favorite (the newest change on its way, else the server's). */
export function useIsFavorite(store: FavoritesStore | null, targets: FavoriteTarget[]): boolean {
  const read = () => targets.some((t) => store?.isFavorite(t) ?? false);
  return useSyncExternalStore(store?.subscribe ?? noop, read, read);
}
