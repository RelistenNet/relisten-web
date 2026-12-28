import 'server-only';

import { cache } from 'react';
import { artistsById } from '@/data/artists';
import { songDetail } from '@/data/songs';
import { songRows } from '@/ui/shows/rows';

/** A song's page: its details, and a table row per time it was played. */
export const loadSong = cache(async (artistSlug: string, songSlug: string) => {
  const song = await songDetail(artistSlug, songSlug);
  const rows = songRows(song, await artistsById(song.performances.map((p) => p.show.artistId)));
  return {
    ...song,
    /** Times played: one row each. */
    performances: rows.length,
    /** Distinct shows; fewer than performances when a song repeats within a show. */
    shows: new Set(rows.map((r) => r.showId)).size,
    rows,
  };
});
