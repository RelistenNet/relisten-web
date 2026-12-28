import { href } from '@timber-js/app/routes';
import {
  historyParams,
  showListParams,
  songListParams,
  venueListParams,
} from '@/lib/searchParams/artistTableParams';

// Both spellings of top and tours land directly on the artist's Shows tab.
function showsDestination(artistSlug: string, shortcut: 'top' | 'tours') {
  const params = { ...showListParams.get() };
  if (shortcut === 'top') params.sort = '-rating';
  return href('/artists/[artistSlug]', { artistSlug }, showListParams.buildSearchParams(params));
}

export const destinations = {
  'top': (slug: string) => showsDestination(slug, 'top'),
  'tours': (slug: string) => showsDestination(slug, 'tours'),
  'songs': (artistSlug: string) =>
    href(
      '/artists/[artistSlug]/songs',
      { artistSlug },
      songListParams.buildSearchParams(songListParams.get())
    ),
  'venues': (artistSlug: string) =>
    href(
      '/artists/[artistSlug]/venues',
      { artistSlug },
      venueListParams.buildSearchParams(venueListParams.get())
    ),
  'recently-added': (artistSlug: string) =>
    href(
      '/artists/[artistSlug]/recently-added',
      { artistSlug },
      showListParams.buildSearchParams(showListParams.get())
    ),
  'today-in-history': (artistSlug: string) =>
    href(
      '/artists/[artistSlug]/today-in-history',
      { artistSlug },
      historyParams.buildSearchParams(historyParams.get())
    ),
};
