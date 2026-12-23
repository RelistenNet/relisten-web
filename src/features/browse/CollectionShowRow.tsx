'use client';

import { useSegmentParams } from '@timber-js/app/client';
import type { ReactNode } from 'react';
import {
  collectionShowSearchParams,
  fromShowParam,
} from '@/lib/searchParams/collectionShowSearchParam';
import Row from '@/ui/base/Row';

/**
 * A collection's show row, marked while its show is open. The year's layout
 * doesn't render again when a show is picked, so the row reads the URL here:
 * its date, and on a date with several shows `?show=` (or none: the first).
 */
export default function CollectionShowRow({
  href,
  month,
  day,
  showId,
  shared,
  firstOnDate,
  children,
}: {
  href: string;
  month: string;
  day: string;
  showId: string;
  /** The date has other shows in the collection. */
  shared: boolean;
  firstOnDate: boolean;
  children: ReactNode;
}) {
  const open = useSegmentParams('/(main)/(shell)/(browse)/[artistSlug]/[year]/[month]/[day]');
  const [{ show: param }] = collectionShowSearchParams.useQueryStates();
  const show = fromShowParam(param);
  // The routes accept unpadded dates (/x/2017/1/21).
  const onDate = Number(open.month) === Number(month) && Number(open.day) === Number(day);
  const active = onDate && (!shared || (show ? show === showId : firstOnDate));
  return (
    <Row href={href} active={active}>
      {children}
    </Row>
  );
}
