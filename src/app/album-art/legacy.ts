import { findArtistBySlug } from '@/data/artists';
import { showByDate } from '@/data/shows';
import { albumArt } from './albumArt';

export async function legacyAlbumArt({
  artistSlug,
  showDate,
}: {
  artistSlug: string;
  showDate: string;
}) {
  const artist = await findArtistBySlug(artistSlug);
  if (!artist) return new Response('Not Found', { status: 404 });

  return albumArt(showByDate.get(artist.id, showDate));
}
