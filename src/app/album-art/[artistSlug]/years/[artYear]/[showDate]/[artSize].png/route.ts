import { getSegmentParams } from '@timber-js/app/server';
import { legacyAlbumArt } from '@/app/album-art/legacy';
import { SEGMENT_PATH } from './$segment';

export function GET() {
  return legacyAlbumArt(getSegmentParams(SEGMENT_PATH));
}
