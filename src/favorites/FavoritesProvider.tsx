'use client';

import { useRouter } from '@timber-js/app/client';
import { createContext, type ReactNode, useEffect, useMemo } from 'react';
import { toast } from 'sonner';
import type { FavoriteSnapshotWire } from '@/domain/favorites';
import { TOASTER_ID } from '@/player/toasts';
import { createFavoritesStore, type FavoritesStore } from './store';
import { createFavoritesTransport } from './transport';

/** Null when signed out: hearts render nothing. */
export const FavoritesContext = createContext<FavoritesStore | null>(null);

const transport = createFavoritesTransport();

/**
 * The listener's favorites for everything under the shell. `snapshot` is the
 * server's read, started (not awaited) by the layout, so the page doesn't wait
 * on it; hearts suspend on it on their own. A new snapshot (sign-in, sign-out, a
 * switch of account: the layout renders again) starts a new store.
 */
export default function FavoritesProvider({
  snapshot,
  children,
}: {
  snapshot: Promise<FavoriteSnapshotWire | null> | null;
  children: ReactNode;
}) {
  const router = useRouter();
  const store = useMemo(
    () =>
      snapshot &&
      createFavoritesStore({
        snapshot,
        transport,
        // The Favorites page and pages kept for Back were rendered before the change.
        onWritten: () => router.invalidate(),
        onRefused: (_target, present, detail) =>
          toast.error(
            detail ||
              (present
                ? 'Couldn’t add that to your favorites.'
                : 'Couldn’t remove that from your favorites.'),
            { toasterId: TOASTER_ID }
          ),
      }),
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- a new snapshot is a new listener's library; the router is stable
    [snapshot]
  );

  useEffect(() => store?.connect(), [store]);

  return <FavoritesContext value={store}>{children}</FavoritesContext>;
}
