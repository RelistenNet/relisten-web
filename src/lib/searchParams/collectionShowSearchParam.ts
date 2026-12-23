import { defineSearchParams } from '@timber-js/app/search-params';
import { z } from 'zod/v4';
import { toSourceParam } from '@/lib/sourceParam';

const PREFIX = 'show_';
/** A show id's body; the prefixed form (an older link's) is accepted too. */
const SHOW_PARAM = /^(show_)?[0-7][0-9a-hjkmnp-tv-z]{25}$/;

/**
 * A show in a collection's browse view (/aadam-jacobs/2017/01/21): `show` picks
 * one when the date has several (docs/collections.md), `source` its tape, as on
 * an artist's. Both carry the id without its prefix, as `?source=` does
 * (src/lib/sourceParam.ts): ?show=0g4qvn2mw87jm6a9ppftbdc2j6.
 */
export const collectionShowSearchParams = defineSearchParams({
  // Anything but a show id is no choice: the date's first show.
  show: z.string().regex(SHOW_PARAM).catch('').default(''),
  source: z.coerce.string().default(''),
});

/** v4 show id → URL value. */
const toShowParam = (showId: string | undefined) => (showId ? showId.replace(/^show_/, '') : '');

/** URL value → v4 show id. Empty for none. */
export const fromShowParam = (param: string | undefined) =>
  !param ? '' : param.startsWith(PREFIX) ? param : PREFIX + param;

/** The query for a collection's show: which show (when the date has several), and its tape. */
export const collectionShowQuery = ({ show, source }: { show?: string; source?: string }) =>
  collectionShowSearchParams.buildSearchParams({
    show: toShowParam(show),
    source: toSourceParam(source),
  });
