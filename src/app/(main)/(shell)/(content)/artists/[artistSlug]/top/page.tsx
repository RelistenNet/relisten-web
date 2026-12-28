import { getSegmentParams, redirect } from '@timber-js/app/server';
import { destinations } from '@/features/artist/shortcuts';
import { SEGMENT_PATH } from './$segment';

export default function TopRedirect() {
  const { artistSlug } = getSegmentParams(SEGMENT_PATH);
  redirect(destinations.top(artistSlug), { permanent: true });
}
