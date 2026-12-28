'use client';

import { usePathname } from '@timber-js/app/client';
import { ArchiveIcon, CopyPlusIcon, EllipsisIcon, FlagIcon } from 'lucide-react';
import { useState } from 'react';
import cn from '@/lib/cn';
import { signInHref } from '@/lib/searchParams/sessionSearchParams';
import { MenuContent, MenuItem, MenuLinkItem, MenuRoot, MenuTrigger } from '@/ui/base/Menu';
import { useArchiveToggle } from './ArchiveControl';
import ReportPlaylistDialog from './ReportPlaylistDialog';
import { useCopyPlaylist } from './useCopyPlaylist';

// A playlist page's less-used actions, behind one ⋯ beside its main ones (Follow
// on a public page; Publish and Edit on the creator's), so the header stays short.

const triggerClass = (pending: boolean) =>
  cn('header-action-quiet data-popup-open:text-text-primary', pending && 'opacity-60');

/** Someone else's public playlist: Make a Copy, Report. */
export function PublicPlaylistMenu({
  publicCode,
  name,
  signedIn,
}: {
  publicCode: string;
  name: string;
  signedIn: boolean;
}) {
  const pathname = usePathname();
  const [reporting, setReporting] = useState(false);
  const { copy, pending } = useCopyPlaylist({ publicCode }, name);

  return (
    <>
      <MenuRoot>
        <MenuTrigger aria-label="More" disabled={pending} className={triggerClass(pending)}>
          <EllipsisIcon className="size-4" aria-hidden />
        </MenuTrigger>
        <MenuContent align="end">
          {signedIn ? (
            <MenuItem onClick={copy} icon={CopyPlusIcon}>
              Make a Copy
            </MenuItem>
          ) : (
            // Signed out, it's the way to sign in (and back here) first.
            <MenuLinkItem href={signInHref(pathname)} icon={CopyPlusIcon}>
              Make a Copy
            </MenuLinkItem>
          )}
          <MenuItem onClick={() => setReporting(true)} icon={FlagIcon}>
            Report…
          </MenuItem>
        </MenuContent>
      </MenuRoot>
      <ReportPlaylistDialog publicCode={publicCode} open={reporting} onOpenChange={setReporting} />
    </>
  );
}

/** The creator's own playlist (not archived): Make a Copy, Archive. */
export function OwnPlaylistMenu({ playlistId, name }: { playlistId: string; name: string }) {
  const copying = useCopyPlaylist({ playlistId }, name);
  const archiving = useArchiveToggle(playlistId, false);
  const pending = copying.pending || archiving.pending;

  return (
    <MenuRoot>
      <MenuTrigger aria-label="More" disabled={pending} className={triggerClass(pending)}>
        <EllipsisIcon className="size-4" aria-hidden />
      </MenuTrigger>
      <MenuContent align="end">
        <MenuItem onClick={copying.copy} icon={CopyPlusIcon}>
          Make a Copy
        </MenuItem>
        <MenuItem onClick={archiving.toggle} icon={ArchiveIcon}>
          Archive
        </MenuItem>
      </MenuContent>
    </MenuRoot>
  );
}
