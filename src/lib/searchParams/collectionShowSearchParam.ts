import { defineSearchParams } from '@timber-js/app/search-params';
import { z } from 'zod/v4';
import { toSourceParam } from '@/lib/sourceParam';

const SHOW_ID = /^show_[0-7][0-9a-hjkmnp-tv-z]{25}$/;

/**
 * A show in a collection's browse view (/aadam-jacobs/2017/01/21): `show` picks
 * one when the date has several (docs/collections.md), `source` its tape, as on
 * an artist's.
 */
export const collectionShowSearchParams = defineSearchParams({
  // Anything but a show id is no choice: the date's first show.
  show: z.string().regex(SHOW_ID).catch('').default(''),
  source: z.coerce.string().default(''),
});

/** The query for a collection's show: which show (when the date has several), and its tape. */
export const collectionShowQuery = ({ show, source }: { show?: string; source?: string }) =>
  collectionShowSearchParams.buildSearchParams({
    show: show ?? '',
    source: toSourceParam(source),
  });
