import { Link } from '@timber-js/app/client';
import { href } from '@timber-js/app/routes';
import { flowRows } from './flow';
import { playlistBlocks } from './blocks';
import { readableDuration, Row } from './PlaylistArticle';
import PlaylistCover from './PlaylistCover';
import type { PlaylistView } from './rows';
import { isTrackRow } from './spec';
import { songRowItem } from '@/player/queue/items';
import { ShowQueueActions } from '@/player/QueueButtons';
import { SongQueueProvider } from '@/player/SongQueue';

/** The writing between tracks shows five lines before Show More, not two (globals.css, `.prose-clamp`). */
const LONGER_PREVIEW = `
  [&_.prose-clamp]:[--prose-clamp-fade:linear-gradient(to_bottom,black_3.6lh,transparent_5lh)]
  [&_.prose-clamp:not([open])>.prose-clamp-body]:max-h-[5lh]
`;

interface Props {
  /** The playlist's share code. */
  playlist: string;
  author: string;
  /** The playlist as its page loads it (loadPlaylistView), saved: posts are rendered at build time. */
  view: PlaylistView;
  /** How many of its tracks to show. */
  tracks: number;
}

/**
 * The start of a playlist in a post, from its page's own parts: the author's
 * writing with the tracks in it. Playing anything plays the whole playlist, in
 * the site's player.
 */
export default function PlaylistPreview({ playlist, author, view, tracks }: Props) {
  const page = href('/playlists/[playlist]', { playlist });
  const trackRows = view.rows.filter(isTrackRow);
  const end = view.rows.indexOf(trackRows[tracks - 1]) + 1;
  const groups = flowRows(playlistBlocks(view.rows.slice(0, end)));

  return (
    <SongQueueProvider
      label={view.name}
      items={trackRows.flatMap((row) => songRowItem(row) ?? [])}
      playlistId={view.playlistId}
      playlist={view.playlistId}
      crossfade={view.crossfade}
      href={page}
    >
      <figure
        aria-label={`Playlist: ${view.name}`}
        className="my-10 rounded-xl border border-hairline bg-surface-raised [&_a]:no-underline"
      >
        <figcaption className="flex flex-wrap items-center gap-3 p-4">
          <PlaylistCover artist={view.mainArtist} size="sm" />
          <div className="me-auto min-w-0">
            <Link
              href={page}
              className="block truncate text-lg/6 font-bold text-foreground hover:underline"
            >
              {view.name}
            </Link>
            <div className="truncate text-xs/5 text-foreground/50">
              By {author} &middot; {view.trackCount} tracks &middot;{' '}
              {readableDuration(view.duration)}
            </div>
          </div>
          <div className="flex items-center gap-1">
            <ShowQueueActions playlist />
          </div>
        </figcaption>

        <div className="px-4 pb-4 sm:pl-2">
          {groups.flatMap((group) =>
            group.rows.map((row) => (
              <div key={row.key} className={row.kind === 'prose' ? LONGER_PREVIEW : undefined}>
                <Row row={row} animate={false} />
              </div>
            ))
          )}
        </div>

        <Link
          href={page}
          className="
            block border-t border-hairline px-4 py-3 text-xs text-foreground/50
            hover:text-foreground
          "
        >
          +{view.trackCount - tracks} more tracks - see the full playlist
        </Link>
      </figure>
    </SongQueueProvider>
  );
}
