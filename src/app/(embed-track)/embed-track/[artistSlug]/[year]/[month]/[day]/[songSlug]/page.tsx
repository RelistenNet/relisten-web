import { href } from '@timber-js/app/routes';
import { loadArtists, loadShow, loadTrackPage } from '@/features/browse/load';
import PlayerManager from '@/player/PlayerManager';
import EmbedTrackList from '@/features/embed/EmbedTrackList';
import { proxyStreamUrl } from '@/player/proxyStreamUrl';
import { createShowDate } from '@/lib/utils';
import { deny, getSegmentParams } from '@timber-js/app/server';
import { SEGMENT_PATH } from './$segment';
import { contextSearchParamsLoader } from './search-params';

export default async function SingleTrackEmbedPage() {
  const { artistSlug, year, month, day, songSlug } = getSegmentParams(SEGMENT_PATH);

  if (!year || !month || !day || !songSlug) return deny(404);

  const { show, tape, artistName } = await loadTrackPage(
    'embed-track',
    { artistSlug, year, month, day, songSlug },
    contextSearchParamsLoader
  );

  const allTracks = tape.sets.flatMap((set) => set.tracks);
  const anchorIndex = allTracks.findIndex((t) => t.slug === songSlug);
  const { context } = contextSearchParamsLoader.get();
  const startIdx = Math.max(0, anchorIndex - context);
  const endIdx = Math.min(allTracks.length, anchorIndex + context + 1);
  const contextTracks = allTracks.slice(startIdx, endIdx);
  const trackSlugs = contextTracks.flatMap((t) => (t.slug ? [t.slug] : []));

  return (
    <>
      {contextTracks.length > 1 && (
        <EmbedTrackList tracks={contextTracks} startPosition={startIdx + 1} />
      )}
      <PlayerManager
        show={show}
        tape={tape}
        artistSlug={artistSlug}
        artistName={artistName}
        songSlug={songSlug}
        play={false}
        trackSlugs={trackSlugs}
      />
    </>
  );
}

export async function metadata() {
  const params = getSegmentParams(SEGMENT_PATH);
  const artists = await loadArtists();
  const artistSlug = params?.artistSlug as string | undefined;
  const year = params?.year as string | undefined;
  const month = params?.month as string | undefined;
  const day = params?.day as string | undefined;
  const songSlug = params?.songSlug as string | undefined;

  const name = artists?.find((a) => a.slug === artistSlug)?.name;

  if (!artistSlug || !name || !year || !month || !day || !songSlug) return {};

  const show = await loadShow(artistSlug, createShowDate(year, month, day));

  const songs = show?.sources
    ?.map((source) => source?.sets?.map((set) => set?.tracks).flat())
    .flat();

  const song = songs?.find((song) => song?.slug === songSlug);
  const audioUrl = proxyStreamUrl(song?.mp3Url);

  return {
    title: [song?.title, createShowDate(year, month, day), name].filter((x) => x).join(' | '),
    description: [show?.venue?.name, show?.venue?.location].filter((x) => x).join(' '),
    alternates: {
      canonical: href('/[artistSlug]/[year]/[month]/[day]/[songSlug]', {
        artistSlug,
        year,
        month,
        day,
        songSlug,
      }),
    },
    openGraph: {
      audio: audioUrl ? [{ url: audioUrl }] : [],
    },
  };
}
