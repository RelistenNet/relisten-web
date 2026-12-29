import type { Source } from '@/domain/types';
import { fromSourceParam } from './sourceParam';

// A show's tapes arrive best first: RelistenApi ranks them (CatalogSourceRanking:
// complete recordings, soundboards, Charlie Miller / Peter Costello, the higher
// etree id, the weighted rating), and every column keeps that order.

/** What every column's slimmed tapes keep, so they agree on which tape is which. */
export type TapeFields = Pick<
  Source,
  | 'id'
  | 'top'
  | 'isSoundboard'
  | 'taper'
  | 'transferrer'
  | 'source'
  | 'upstreamIdentifier'
  | 'avgRatingWeighted'
  | 'duration'
>;

export const sortTracksInSources = (sources: Source[]) => {
  for (const source of sources) {
    if (!source.sets) continue;
    source.sets.sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
    for (const set of source.sets) {
      set.tracks?.sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
    }
  }
};

/**
 * The tape `?source=` names (the v4 source id without its prefix), or the
 * API's first, its best. One rule for the server (a track page's player) and
 * the client columns, so both pick the same tape.
 */
export const activeTape = <S extends TapeFields>(
  sources: S[],
  sourceParam: string | undefined
): S | undefined => {
  const wanted = fromSourceParam(sourceParam);
  return sources.find((s) => s.id === wanted) ?? sources[0];
};
