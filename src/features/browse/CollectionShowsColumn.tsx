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
import Row from '@/ui/base/Row';
import Tag from '@/ui/base/Tag';

/**
 * A collection's shows in one year, each with its performer. A show links to
 * its performer's browse view: a collection has no show columns of its own.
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
  // collection's own list names them. Their pages don't open yet (RE-117), so
  // their shows aren't linked.
  const performerName = new Map(performers.map((p) => [p.artistId, p.name]));
  // A year the collection has no shows in is missing, not an empty column.
  if (!years.some((y) => y.year === year)) deny(404);

  return (
    <Column heading={year}>
      {shows.map((show) => {
        const artist = directory.byId.get(show.artistId);
        const date = splitShowDate(show.date);
        return (
          <Row
            key={show.id}
            href={
              artist
                ? href('/[artistSlug]/[year]/[month]/[day]', { artistSlug: artist.slug, ...date })
                : undefined
            }
          >
            <div className="min-w-0">
              {/* The date and who played: what tells a collection's shows apart. */}
              <Flex className="min-w-0 items-baseline gap-1.5">
                <span className="shrink-0 tabular-nums">
                  {removeLeadingZero(date.month)}/{date.day}
                </span>
                <span aria-hidden className="shrink-0 text-foreground-muted">
                  –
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
          </Row>
        );
      })}
    </Column>
  );
}
