import { getSegmentParams } from '@timber-js/app/server';
import { resolveLegacyShow } from '@/data/legacy';
import { showById } from '@/data/shows';
import { albumArtSearchParams } from '@/lib/searchParams/albumArtSearchParams';
import { albumArt } from '../albumArt';
import { SEGMENT_PATH } from './$segment';

export async function GET() {
  const { showId: rawShowId } = getSegmentParams(SEGMENT_PATH);
  const showId = rawShowId.startsWith('show_') ? rawShowId : await resolveLegacyShow(rawShowId);
  if (!showId) return new Response('Not Found', { status: 404 });

  return albumArt(showById.get(showId), albumArtSearchParams.get());
}
