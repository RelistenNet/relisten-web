import { defineSearchParams } from '@timber-js/app/search-params';
import type { SearchParamCodec } from '@timber-js/app/search-params';
import { playlistStartSearchParams } from './playlistStartSearchParams';

/** A published playlist's share code; anything else is none. */
const playlistCodeCodec: SearchParamCodec<string | null> = {
  parse(value) {
    const str = Array.isArray(value) ? value[value.length - 1] : value;
    return str && /^[0-9a-f]{32}$/.test(str) ? str : null;
  },
  serialize: (code) => code || null,
};

/**
 * The Share as Image route's query: the moment (`?t=`) and, played from a
 * published playlist, which one and its entry (`?playlist=&entry=`), so the
 * QR code opens the playlist there. The route checks the playlist is public.
 */
export const shareImageSearchParams = defineSearchParams({
  ...playlistStartSearchParams.codecs,
  playlist: playlistCodeCodec,
});
