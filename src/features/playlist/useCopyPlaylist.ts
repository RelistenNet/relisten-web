'use client';

import { useRouter } from '@timber-js/app/client';
import { href } from '@timber-js/app/routes';
import { useTransition } from 'react';
import { toast } from 'sonner';
import { reportStaleAction, TOASTER_ID } from '@/player/toasts';
import { copyPublicPlaylist, duplicatePlaylist } from '@/playlists/commands';
import { PlaylistWriteError } from '@/playlists/transport';

// Make a Copy, as the app has it: a new private playlist of the listener's own,
// to change as they like, and then its page. Someone else's public playlist is
// copied by the server (with its name); one of their own is re-created here as
// "<name> copy", the way the app duplicates one.

export type CopySource = { publicCode: string } | { playlistId: string };

/** Makes the copy (signed in) and opens it; `pending` while it's being made. */
export function useCopyPlaylist(source: CopySource, name: string) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const copy = () =>
    startTransition(async () => {
      try {
        const { playlistId } =
          'publicCode' in source
            ? await copyPublicPlaylist(source.publicCode)
            : await duplicatePlaylist(source.playlistId);
        // The listener's playlists changed: drop pages cached from before.
        router.invalidate();
        await router.push(href('/playlists/[playlist]', { playlist: playlistId }));
        toast.success(`Made a copy of ${name}.`, { toasterId: TOASTER_ID });
      } catch (err) {
        if (reportStaleAction(err)) return;
        toast.error(
          err instanceof PlaylistWriteError && err.kind === 'signed-out'
            ? 'Sign in to copy playlists.'
            : err instanceof PlaylistWriteError && err.detail
              ? err.detail
              : 'Couldn’t copy it. Try again in a moment.',
          { toasterId: TOASTER_ID }
        );
      }
    });

  return { copy, pending };
}
