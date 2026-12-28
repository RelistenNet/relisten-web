import { dateSearchParams } from '@/lib/searchParams/dateSearchParam';
import { tableSearchParams } from '@/ui/table/params';

export const showFilterIds = ['year', 'sbd'] as const;
export const showListParams = tableSearchParams(showFilterIds);
export const historyParams = showListParams.extend(dateSearchParams.codecs);
export const songListParams = tableSearchParams([]);
export const venueFilterIds = ['country'] as const;
export const venueListParams = tableSearchParams(venueFilterIds);
