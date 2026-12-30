'use client';

import { useEffect, useEffectEvent } from 'react';
import { playlistStartSearchParams } from '@/lib/searchParams/playlistStartSearchParams';
import { playSongRows } from '@/player/commands';
import { useSongQueue } from '@/player/SongQueue';

/**
 * A link into a playlist (`?entry=…&t=…`, a shared image's QR code): the
 * playlist plays from that entry at that moment, as a track page's `?t=` does,
 * waiting for the visitor where the browser won't autoplay. Its card is
 * scrolled to. An entry that isn't in the playlist (any more) does nothing.
 *
 * The link's query is then dropped from the URL (in place, no request): it
 * started playback once, and Back to this page later mustn't start it again.
 */
export default function PlaylistLinkStart() {
  const [{ entry, t }, setParams] = playlistStartSearchParams.useQueryStates();
  const queue = useSongQueue();

  // The queue and time are read when the link is followed; only another entry re-runs it.
  const start = useEffectEvent((entry: string) => {
    // After this commit: hydratePlayer (an ancestor's effect, run after this
    // one) reads `?t=` to let the link, not the saved position, pick the time.
    setTimeout(
      () =>
        void setParams({ entry: null, t: 0 }, { shallow: true, history: 'replace', scroll: false })
    );
    if (!queue?.items.some((item) => item.key === entry)) return;
    playSongRows({ ...queue, startKey: entry, startTime: t, fromLink: true });
    document
      .querySelector(`[data-row-id="${CSS.escape(entry)}"]`)
      ?.scrollIntoView({ block: 'center' });
  });

  useEffect(() => {
    if (entry) start(entry);
  }, [entry]);

  return null;
}
