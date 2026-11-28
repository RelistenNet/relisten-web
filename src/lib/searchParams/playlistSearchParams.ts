import { defineSearchParams } from '@timber-js/app/search-params';
import { z } from 'zod/v4';

/**
 * A playlist's page: its text compact (each long block cut to its first lines,
 * a Show More under it) or full (all of it, as written).
 */
export const playlistSearchParams = defineSearchParams({
  text: z.enum(['compact', 'full']).default('compact'),
});
