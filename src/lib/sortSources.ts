import type { Source } from '@/domain/types';
import { fromSourceParam } from './sourceParam';

const getEtreeId = (s = '') =>
  Number(
    s
      .split('.')
      .reverse()
      .find((x) => /^[0-9]+$/.test(x))
  );

// A show's tapes, best first: complete ones before partial ones, then
// soundboards, Charlie Miller (GD) / Peter Costello (JRAD), the higher etree id,
// the higher weighted rating. RelistenApi's CatalogSourceRanking mirrors it;
// once the show endpoint returns tapes in that order, this can go.

/**
 * A tape this much shorter than the show's longest is partial (a set, an FM
 * fragment, a "partial upgrade"): it plays after every complete one. Complete
 * recordings of a show land within a few percent of each other; partial ones
 * run 18–55% in the catalog.
 */
export const COMPLETE_FRACTION = 0.75;

/** What the sort reads: a column's slimmed tapes keep these, so every column orders tapes alike. */
export type SortableSource = Pick<
  Source,
  | 'id'
  | 'isSoundboard'
  | 'taper'
  | 'transferrer'
  | 'source'
  | 'upstreamIdentifier'
  | 'avgRatingWeighted'
  | 'duration'
>;

export const sortSources = <S extends SortableSource>(sources: S[]): S[] => {
  if (!sources) return [];
  const longest = Math.max(0, ...sources.map((s) => s.duration ?? 0));
  const complete = (s: SortableSource) => (s.duration ?? 0) >= COMPLETE_FRACTION * longest;

  return [...sources].sort((a, b) => {
    // 0. Complete tapes before partial ones
    const whole = Number(complete(b)) - Number(complete(a));
    if (whole !== 0) return whole;

    // 1. SBD first
    const sbd = Number(b.isSoundboard) - Number(a.isSoundboard);
    if (sbd !== 0) return sbd;

    // 2. Charlie Miller (GD) / Pete Costello (JRAD) first
    const specialTaper = (t: SortableSource) =>
      /(charlie miller)|(peter costello)/i.test([t.taper, t.transferrer, t.source].join(''));
    const taper = Number(specialTaper(b)) - Number(specialTaper(a));
    if (taper !== 0) return taper;

    // 3. Higher etree ID first
    const etree = getEtreeId(b.upstreamIdentifier) - getEtreeId(a.upstreamIdentifier);
    if (etree !== 0) return etree;

    // 4. Higher weighted rating first
    return (b.avgRatingWeighted ?? 0) - (a.avgRatingWeighted ?? 0);
  });
};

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
 * top-sorted one. One rule for the server (a track page's player) and the
 * client columns, so both pick the same tape.
 */
export const activeTape = <S extends SortableSource>(
  sources: S[],
  sourceParam: string | undefined
): S | undefined => {
  const sorted = sortSources(sources);
  const wanted = fromSourceParam(sourceParam);
  return sorted.find((s) => s.id === wanted) ?? sorted[0];
};
