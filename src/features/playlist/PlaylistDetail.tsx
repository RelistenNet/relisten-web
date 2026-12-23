import type { ReactNode } from 'react';
import type { PlaylistContent } from '@/domain/playlists';
import { loadPlaylistView } from './load';
import { editPlaylistHref } from './editFocus';
import PlaylistArticle, { type PlaylistCrumb } from './PlaylistArticle';

/** A playlist's page (published, or a listener's own): its article, built on the server. */
export default async function PlaylistDetail({
  playlist,
  byline = [],
  actions,
  publicPlaylistId,
  crumb,
  editable = false,
  href,
}: {
  playlist: PlaylistContent;
  /** The byline's leading items ("By alice", a link back, "Published"). */
  byline?: ReactNode[];
  /** At the top right (the owner's Edit). */
  actions?: ReactNode;
  /** The public page's: plays started there are credited to the playlist. */
  publicPlaylistId?: string;
  crumb?: PlaylistCrumb;
  /** The owner's own, unarchived: a pencil on each block of text opens the editor there. */
  editable?: boolean;
  /** Its page for the player to link back to (the public page's share code); its id by default. */
  href?: string;
}) {
  const view = await loadPlaylistView(playlist);
  return (
    <PlaylistArticle
      view={view}
      byline={byline}
      actions={actions}
      publicPlaylistId={publicPlaylistId}
      crumb={crumb}
      href={href}
      editHref={editable ? (focus) => editPlaylistHref(playlist.playlistId, focus) : undefined}
    />
  );
}
