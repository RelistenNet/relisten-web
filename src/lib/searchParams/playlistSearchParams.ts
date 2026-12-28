import { defineSearchParams } from '@timber-js/app/search-params';
import { z } from 'zod/v4';

/**
 * A playlist's page: its text full (all of it, as written: the clean URL, so the
 * page reads as its editor lays it out) or compact (`?text=compact`: each long
 * block cut to its first lines, a Show More under it). `?text=full` links from
 * when compact was the default still parse, as full.
 */
export const playlistSearchParams = defineSearchParams({
  text: z.enum(['compact', 'full']).default('full'),
});
