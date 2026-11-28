'use client';

import { usePathname, useRouter } from '@timber-js/app/client';
import { HeartIcon } from 'lucide-react';
import { useOptimistic, useTransition } from 'react';
import { toast } from 'sonner';
import cn from '@/lib/cn';
import { signInHref } from '@/lib/searchParams/sessionSearchParams';
import { reportStaleAction, TOASTER_ID } from '@/player/toasts';
import { PlaylistWriteError, playlistTransport } from '@/playlists/transport';

// Following someone else's public playlist (RelistenApi
// docs/design/2026-11-18-playlist-sharing.md) puts it in the listener's library,
// beside their own, on every device. Like a favorite, both ways are one click.
// Whether they follow it is the server's (the page reads their library); the
// button shows the change at once and the page is read again after it.

export default function FollowPlaylist({
  publicCode,
  playlistId,
  name,
  following,
  signedIn,
}: {
  publicCode: string;
  playlistId: string;
  name: string;
  following: boolean;
  signedIn: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  const [shown, setShown] = useOptimistic(following);

  if (!signedIn) {
    return (
      <a href={signInHref(pathname)} className="header-action">
        <HeartIcon className="size-4" aria-hidden />
        Follow
      </a>
    );
  }

  const toggle = () =>
    startTransition(async () => {
      const follow = !shown;
      setShown(follow);
      try {
        if (follow) await playlistTransport.follow(publicCode);
        else await playlistTransport.unfollow(playlistId);
        // The library (its listing, the account page) changed: drop pages cached from before.
        router.invalidate();
        await router.refresh();
        toast.success(follow ? `Following ${name}.` : `Unfollowed ${name}.`, {
          toasterId: TOASTER_ID,
        });
      } catch (err) {
        if (reportStaleAction(err)) return;
        toast.error(
          err instanceof PlaylistWriteError && err.kind === 'signed-out'
            ? 'Sign in to follow playlists.'
            : err instanceof PlaylistWriteError && err.detail
              ? err.detail
              : `Couldn’t ${follow ? 'follow' : 'unfollow'} it. Try again in a moment.`,
          { toasterId: TOASTER_ID }
        );
      }
    });

  return (
    <button
      type="button"
      onClick={toggle}
      disabled={pending}
      aria-pressed={shown}
      className={cn(shown ? 'header-action-active' : 'header-action', 'disabled:opacity-50')}
    >
      <HeartIcon className={cn('size-4', shown && 'fill-current')} aria-hidden />
      {shown ? 'Following' : 'Follow'}
    </button>
  );
}
