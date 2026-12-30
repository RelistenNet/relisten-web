import { defineSearchParams } from '@timber-js/app/search-params';
import type { SearchParamCodec } from '@timber-js/app/search-params';
import { formatTimeParam, parseTimeParam } from '@/lib/timeParam';

/** No recording runs a day: past that, `?t=` isn't a moment in one. */
const MAX_SECONDS = 24 * 60 * 60;

const timeCodec: SearchParamCodec<number> = {
  parse(value) {
    if (value === undefined || value === null) return 0;
    const str = Array.isArray(value) ? value[value.length - 1] : value;
    const seconds = parseTimeParam(str ?? '');
    // Anything but a real moment in a recording (NaN, `1e309`, `1e308`) is the start.
    return seconds > 0 && seconds <= MAX_SECONDS ? seconds : 0;
  },
  serialize(value) {
    return value > 0 ? formatTimeParam(value) : null;
  },
};

export const tSearchParamsLoader = defineSearchParams({
  t: timeCodec,
});
