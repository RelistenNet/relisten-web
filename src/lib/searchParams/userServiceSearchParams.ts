import { defineSearchParams } from '@timber-js/app/search-params';
import { z } from 'zod/v4';
import { SEARCH_SCOPES } from '@/lib/search';

// User Service routes live outside Timber's route map. Build their query
// strings with the same codecs as the website's own routes.
export const userServiceSearchParams = defineSearchParams({
  q: z.string(),
  scope: z.enum(SEARCH_SCOPES),
  page: z.coerce.number().int().min(1),
  /** Typeahead: the API answers faster and leaves recordings and reviews out of All. */
  typing: z.stringbool(),
});

/** The upstream directory takes an artist filter and page size in addition to the website filters. */
export const userServicePlaylistParams = defineSearchParams({
  sort: z.string(),
  limit: z.coerce.number().int().positive(),
  artist: z.string().optional(),
  cursor: z.string().optional(),
});

/** `/api/user/v1/library/changes`: the cursor to read changes after. */
export const userServiceLibraryChangesParams = defineSearchParams({
  after: z.string(),
});
