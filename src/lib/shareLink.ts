import { href } from '@timber-js/app/routes';
import { playlistStartSearchParams } from '@/lib/searchParams/playlistStartSearchParams';
import { trackSearchParams } from '@/lib/searchParams/trackSearchParams';
import { toSourceParam } from '@/lib/sourceParam';
import { splitShowDate } from '@/lib/utils';

// Where a shared moment links (a Share as Image QR code): a published playlist
// played from one of its entries, else the track's page. Both start at `t`.
// Shared by the image route and the client that shares it, so the QR code and
// the shared URL agree.

export type ShareMoment = {
  artistSlug: string;
  /** YYYY-MM-DD */
  date: string;
  trackSlug: string;
  sourceId: string;
  /** The show's top tape: the track link needn't name it. */
  topTape?: boolean;
  /** Seconds into the file. */
  t: number;
  /** A published playlist's share code, with the entry playing: the link opens the playlist there. */
  playlist?: { code: string; entry: string };
};

/** The shared moment's page, a path with its query. */
export function shareLinkHref(m: ShareMoment): string {
  const t = Math.floor(m.t);
  if (m.playlist) {
    return href(
      '/playlists/[playlist]',
      { playlist: m.playlist.code },
      playlistStartSearchParams.buildSearchParams({ entry: m.playlist.entry, t })
    );
  }
  const { year, month, day } = splitShowDate(m.date);
  return href(
    '/[artistSlug]/[year]/[month]/[day]/[songSlug]',
    { artistSlug: m.artistSlug, year, month, day, songSlug: m.trackSlug },
    trackSearchParams.buildSearchParams({
      source: m.topTape ? '' : toSourceParam(m.sourceId),
      t,
    })
  );
}

/**
 * A queue context's playlist page (`QueueContext.href`), as a share code, when
 * it's a published one's: a creator's own playlist is linked by its id, which
 * no one else can open, so it's never shared.
 */
export function publicCodeOf(contextHref: string | undefined): string | undefined {
  return contextHref?.match(/^\/playlists\/([0-9a-f]{32})(?:[/?#]|$)/)?.[1];
}
