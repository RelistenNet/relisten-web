import { defineSearchParams } from '@timber-js/app/search-params';
import { z } from 'zod/v4';
import { toSourceParam } from '@/lib/sourceParam';

export const sourceSearchParamsLoader = defineSearchParams({
  source: z.coerce.string().default(''),
});

/** The `source=…` query for a show or track link: a source id, prefixed or not. */
export const sourceQuery = (source: string | null | undefined) =>
  sourceSearchParamsLoader.buildSearchParams({ source: toSourceParam(source) });

/** The same for one of a show's tapes: none for its top tape, which the show opens on anyway. */
export const tapeQuery = (tape: { id: string; top?: boolean } | undefined) =>
  sourceQuery(tape?.top ? undefined : tape?.id);
