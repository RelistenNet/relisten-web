import { href } from '@timber-js/app/routes';
import { deny, redirect } from '@timber-js/app/server';
import { denyIfUnavailable, getOwnPlaylist } from '@/data/playlists';
import { signInHref } from '@/lib/searchParams/sessionSearchParams';
import { PencilIcon } from 'lucide-react';
import { focusIn, playlistEditSearchParams } from './editFocus';
import { loadPlaylistResolved } from './load';
import { OWN_PLAYLISTS_CRUMBS } from './PlaylistArticle';
import PlaylistEditor from './PlaylistEditor';

/**
 * The editor for one of the signed-in listener's playlists (docs/playlist-editing.md).
 * The server resolves tracks and renders prose; the editor lays out its draft
 * from them. An archived playlist can't be edited, so it goes back to its page.
 */
export default async function EditPlaylist({ playlistId }: { playlistId: string }) {
  const pathname = href('/playlists/[playlist]/edit', { playlist: playlistId });
  const ownHref = href('/playlists/[playlist]', { playlist: playlistId });
  const result = await getOwnPlaylist(playlistId).catch(denyIfUnavailable);
  if (result.kind === 'signed-out') redirect(signInHref(pathname));
  if (result.kind === 'missing') deny(404);
  if (result.archived) redirect(ownHref);
  // Its page: at its share code while it's published (as OwnPlaylist redirects), so
  // Done lands there directly, with no redirect to reset the scroll position.
  const doneHref =
    result.publicCode && !result.takenDown
      ? href('/playlists/[playlist]', { playlist: result.publicCode })
      : ownHref;
  const [resolved, { focus }] = await Promise.all([
    loadPlaylistResolved(result.playlist),
    playlistEditSearchParams.get(),
  ]);

  return (
    <PlaylistEditor
      // A draft per playlist: another playlist's editor starts fresh.
      key={result.playlist.playlistId}
      initial={result.playlist}
      resolved={resolved}
      viewHref={ownHref}
      doneHref={doneHref}
      publicCode={result.publicCode}
      takenDown={result.takenDown}
      // A pencil's: the field it opens on, if the playlist still has it.
      initialFocus={focusIn(result.playlist, focus) ?? undefined}
      // The page's, so opening the editor moves nothing.
      crumbs={OWN_PLAYLISTS_CRUMBS}
      // In the read view's byline slot ("Published"), so opening the editor shifts nothing.
      byline={[
        <span key="editing" className="font-medium text-amber-600 dark:text-amber-400">
          <PencilIcon className="mr-1 inline size-3.5 align-[-0.125em]" aria-hidden />
          Editing
        </span>,
        'Changes save automatically',
      ]}
    />
  );
}

export async function editPlaylistMetadata({ playlistId }: { playlistId: string }) {
  const result = await getOwnPlaylist(playlistId).catch(() => null);
  return {
    title: result?.kind === 'found' ? `[EDITING] ${result.playlist.name}` : '[EDITING] Playlist',
  };
}
