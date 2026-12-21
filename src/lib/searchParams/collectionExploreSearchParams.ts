import { defineSearchParams } from '@timber-js/app/search-params';
import { z } from 'zod/v4';

/** A collection's explore page: `performers=all` lists every performer, not just the first. */
export const collectionExploreSearchParams = defineSearchParams({
  performers: z.enum(['all']).optional().catch(undefined),
});
