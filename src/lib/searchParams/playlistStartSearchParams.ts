import { defineSearchParams } from '@timber-js/app/search-params';
import type { SearchParamCodec } from '@timber-js/app/search-params';
import { tSearchParamsLoader } from './tSearchParam';

const ENTRY_PREFIX = 'playlist_entry_';
const ENTRY_BODY = /^[0-9a-z]{26}$/;

/** A playlist entry's id, in the URL without its `playlist_entry_` prefix. Anything else is none. */
const entryCodec: SearchParamCodec<string | null> = {
  parse(value) {
    const str = Array.isArray(value) ? value[value.length - 1] : value;
    if (!str) return null;
    const body = str.startsWith(ENTRY_PREFIX) ? str.slice(ENTRY_PREFIX.length) : str;
    return ENTRY_BODY.test(body) ? ENTRY_PREFIX + body : null;
  },
  serialize: (entry) => (entry ? entry.replace(ENTRY_PREFIX, '') : null),
};

/**
 * Where a link into a playlist starts playing (a shared image's QR code):
 * `?entry=` and `?t=` (seconds into the entry's file, as `#t=` timestamps are).
 */
export const playlistStartSearchParams = defineSearchParams({
  entry: entryCodec,
  ...tSearchParamsLoader.codecs,
});
