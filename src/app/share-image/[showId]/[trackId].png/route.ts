import { getSegmentParams } from '@timber-js/app/server';
import { artistsById } from '@/data/artists';
import { getPublicPlaylist } from '@/data/playlists';
import { isMissing } from '@/data/resource';
import { showById } from '@/data/shows';
import { shareCard } from '@/features/share/ShareCard';
import { metadataBase } from '@/lib/deployment/server';
import { shareImageSearchParams } from '@/lib/searchParams/shareImageSearchParams';
import { shareLinkHref } from '@/lib/shareLink';
import { SEGMENT_PATH } from './$segment';

/**
 * Share as Image: a track at a moment (`?t=`), as a square PNG with a QR code
 * to it. Played from a published playlist (`?playlist=&entry=`), the card names
 * the playlist and the QR code opens it at that entry; a playlist that isn't
 * public, or doesn't hold that entry playing this track, is left out.
 */
export async function GET() {
  const { showId, trackId } = getSegmentParams(SEGMENT_PATH);
  const { t: asked, playlist: code, entry } = shareImageSearchParams.get();

  // Not deny(): in a route handler it surfaces as a 500.
  const show = await showById.get(showId).catch((err) => {
    if (isMissing(err)) return null;
    throw err;
  });
  const source = show?.sources.find((s) =>
    s.sets.some((set) => set.tracks.some((tr) => tr.id === trackId))
  );
  const track = source?.sets.flatMap((set) => set.tracks).find((tr) => tr.id === trackId);
  if (!show || !source || !track?.slug) return new Response('Not Found', { status: 404 });
  // Within the track: the card and its link say the same moment.
  const t = Math.floor(track.duration ? Math.min(asked, track.duration) : asked);

  const [artists, published] = await Promise.all([
    artistsById([show.artistId]),
    code && entry ? getPublicPlaylist(code).catch(() => null) : null,
  ]);
  const artist = artists.get(show.artistId);
  if (!artist) return new Response('Not Found', { status: 404 });
  // Named only when it's public and the entry plays this track.
  const playlistEntry = published?.segments
    .flatMap((seg) => seg.entries)
    .find((e) => e.id === entry && e.trackId === trackId);
  const fromPlaylist = playlistEntry ? published : null;

  const link = new URL(
    shareLinkHref({
      artistSlug: artist.slug,
      date: show.date,
      trackSlug: track.slug,
      sourceId: source.id,
      topTape: source.top,
      t,
      playlist: fromPlaylist && code && entry ? { code, entry } : undefined,
    }),
    metadataBase()
  ).toString();

  const response = await shareCard({
    show,
    artistName: artist.name,
    title: track.title ?? track.slug,
    duration: track.duration ?? 0,
    t,
    clip: playlistEntry && {
      start: playlistEntry.startMs !== undefined ? playlistEntry.startMs / 1000 : undefined,
      end: playlistEntry.endMs !== undefined ? playlistEntry.endMs / 1000 : undefined,
    },
    playlist: fromPlaylist ? { name: fromPlaylist.name, creator: fromPlaylist.creator } : undefined,
    link,
  });
  // One render per moment: the same URL is the same image, until a playlist is
  // renamed. Not in development, where the card's design changes under the URL.
  response.headers.set(
    'Cache-Control',
    process.env.NODE_ENV === 'production' ? 'public, max-age=3600, s-maxage=86400' : 'no-store'
  );
  return response;
}
