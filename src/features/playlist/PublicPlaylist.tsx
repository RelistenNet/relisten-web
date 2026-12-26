import { href } from '@timber-js/app/routes';
import { deny } from '@timber-js/app/server';
import { metadataBase } from '@/lib/deployment/server';
import { ogImageSearchParams } from '@/lib/searchParams/ogImageSearchParams';
import { denyIfUnavailable, getPlaylistLibrary, getPublicPlaylist } from '@/data/playlists';
import { sessionCookie } from '@/lib/session/sessionCookie';
import FollowPlaylist from './FollowPlaylist';
import { PLAYLIST_CARD_SIZE } from './PlaylistCard';
import { PUBLIC_PLAYLISTS_CRUMBS } from './PlaylistArticle';
import PlaylistDetail from './PlaylistDetail';
import { PublicPlaylistMenu } from './PlaylistMoreMenu';

/** A published playlist, open to anyone with the link. Private, archived and taken-down ones are 404s. */
export default async function PublicPlaylist({ publicCode }: { publicCode: string }) {
  const playlist = await getPublicPlaylist(publicCode).catch(denyIfUnavailable);
  if (!playlist) deny(404);
  const signedIn = sessionCookie.get() !== null;
  const following = signedIn && (await viewerFollows(playlist.playlistId));
  return (
    <PlaylistDetail
      playlist={playlist}
      publicPlaylistId={playlist.playlistId}
      // Listeners other than its creator reach it by its share code.
      href={href('/playlists/[playlist]', { playlist: publicCode })}
      crumbs={PUBLIC_PLAYLISTS_CRUMBS}
      byline={[`By ${playlist.creator}`]}
      actions={
        <>
          <FollowPlaylist
            publicCode={publicCode}
            playlistId={playlist.playlistId}
            name={playlist.name}
            following={following}
            signedIn={signedIn}
          />
          <PublicPlaylistMenu publicCode={publicCode} name={playlist.name} signedIn={signedIn} />
        </>
      }
    />
  );
}

/**
 * Whether the signed-in listener follows it. A User Service outage reads as not
 * following, so the page still renders (and following again changes nothing).
 */
async function viewerFollows(playlistId: string): Promise<boolean> {
  const library = await getPlaylistLibrary().catch(() => null);
  return !!library?.followed.some((p) => p.playlist_id === playlistId);
}

export async function publicPlaylistMetadata({ publicCode }: { publicCode: string }) {
  const playlist = await getPublicPlaylist(publicCode).catch(() => null);
  if (!playlist) return {};
  // The card (./PlaylistCard, at the route's opengraph-image) changes with the
  // playlist, so its URL carries the revision: link unfurlers cache by URL. The
  // image route isn't in the typed route map, so it's the page's href plus its file.
  // (timber.js#1330: href() can't name segment files yet.)
  const image = new URL(
    ogImageSearchParams.href(
      `${href('/playlists/[playlist]', { playlist: publicCode })}/opengraph-image.png`,
      {
        v: playlist.revision,
      }
    ),
    metadataBase()
  );
  return {
    title: `${playlist.name} | A playlist by ${playlist.creator}`,
    description: playlist.description,
    openGraph: {
      images: [
        {
          url: image.href,
          ...PLAYLIST_CARD_SIZE,
          alt: `${playlist.name}, a playlist by ${playlist.creator}`,
        },
      ],
    },
  };
}
