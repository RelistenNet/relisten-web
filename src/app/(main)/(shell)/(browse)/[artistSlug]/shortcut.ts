import { getSegmentParams } from '@timber-js/app/server';
import { findArtistBySlug } from '@/data/artists';
import { destinations } from '@/features/artist/shortcuts';
import { SEGMENT_PATH } from './$segment';

export function artistShortcut(shortcut: keyof typeof destinations) {
  return async function GET() {
    // Browse also accepts collections, which have no artist pages.
    const artist = await findArtistBySlug(getSegmentParams(SEGMENT_PATH).artistSlug);
    if (!artist) return new Response('Not Found', { status: 404 });

    return new Response(null, {
      status: 308,
      headers: { Location: destinations[shortcut](artist.slug) },
    });
  };
}
