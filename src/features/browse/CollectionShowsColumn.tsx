import { deny } from '@timber-js/app/server';
import { href } from '@timber-js/app/routes';
import { getArtistDirectory } from '@/data/artists';
import {
  collectionArtists,
  collectionBySlug,
  collectionYears,
  collectionYearShows,
} from '@/data/collections';
import { removeLeadingZero, splitShowDate } from '@/lib/utils';
import Column from '@/ui/base/Column';
import Flex from '@/ui/base/Flex';
import { collectionShowQuery } from '@/lib/searchParams/collectionShowSearchParam';
import CollectionShowRow from './CollectionShowRow';
import Tag from '@/ui/base/Tag';

/**
 * A collection's shows in one year, each with its performer. A show opens in
 * the collection's own show columns (docs/collections.md).
 */
export default async function CollectionShowsColumn({
  collectionSlug,
  year,
}: {
  collectionSlug: string;
  year: string;
}) {
  const collection = await collectionBySlug.orDeny(collectionSlug);
  const [years, shows, directory, performers] = await Promise.all([
    collectionYears.get(collection.id),
    collectionYearShows.get(collection.id, Number(year), ''),
    getArtistDirectory(),
    collectionArtists.get(collection.id),
  ]);
  // The directory leaves out search-only artists (Garcia/Grisman), but the
  // collection's own list names them.
  const performerName = new Map(performers.map((p) => [p.artistId, p.name]));
  // A year the collection has no shows in is missing, not an empty column.
  if (!years.some((y) => y.year === year)) deny(404);

  return (
    <Column heading={year}>
      {shows.map((show, index) => {
        const artist = directory.byId.get(show.artistId);
        const date = splitShowDate(show.date);
        const onDate = shows.filter((s) => s.date === show.date);
        const shared = onDate.length > 1;
        return (
          <CollectionShowRow
            key={show.id}
            // The show stays in the collection; on a shared date, `?show=` names it.
            href={href(
              '/[artistSlug]/[year]/[month]/[day]',
              { artistSlug: collectionSlug, ...date },
              shared ? collectionShowQuery({ show: show.id }) : undefined
            )}
            month={date.month}
            day={date.day}
            showId={show.id}
            shared={shared}
            firstOnDate={shows.findIndex((s) => s.date === show.date) === index}
          >
            <div className="min-w-0">
              {/* The date and who played: what tells a collection's shows apart. */}
              <Flex className="min-w-0 items-baseline gap-1.5">
                <span className="shrink-0 tabular-nums">
                  {removeLeadingZero(date.month)}/{date.day}:
                </span>
                <span className="truncate">
                  {artist?.name ?? performerName.get(show.artistId) ?? 'Unknown artist'}
                </span>
                {show.sbd && <Tag className="shrink-0">SBD</Tag>}
              </Flex>
              {show.venue && (
                <div className="my-0.5 text-xxs leading-3.5 text-foreground-muted">
                  <div className="truncate">{show.venue.name}</div>
                  <div className="truncate">{show.venue.location}</div>
                </div>
              )}
            </div>
          </CollectionShowRow>
        );
      })}
    </Column>
  );
}
