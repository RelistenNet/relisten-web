import { Link } from '@timber-js/app/client';
import { href } from '@timber-js/app/routes';
import { getArtistDirectory } from '@/data/artists';
import { collectionArtists, collectionBySlug, collectionYears } from '@/data/collections';
import { numberFormat, simplePluralize } from '@/lib/utils';
import { collectionExploreSearchParams } from '@/lib/searchParams/collectionExploreSearchParams';
import PageHeader from '@/ui/base/PageHeader';

// A collection's explore page (/collections/{slug}): what it is, where it
// comes from, and who's in it. Its years and shows are browsed at /{slug}
// (docs/collections.md).

/**
 * Performers listed until "Show All" asks for the rest (?performers=all):
 * Aadam Jacobs has 1,945, too many to send with every visit.
 */
const FIRST = 60;

export default async function CollectionExplore({
  collectionSlug,
  allPerformers,
}: {
  collectionSlug: string;
  allPerformers: boolean;
}) {
  const collection = await collectionBySlug.orDeny(collectionSlug);
  const [years, performers, directory] = await Promise.all([
    collectionYears.get(collection.id),
    collectionArtists.get(collection.id),
    getArtistDirectory(),
  ]);
  const span = years.length ? [years.at(-1)?.year, years[0]?.year].filter(Boolean) : [];
  const byShows = [...performers].sort((a, b) => b.showCount - a.showCount);

  const performerList = (list: typeof byShows) => (
    <ul role="list" className="m-0 list-none columns-1 gap-6 p-0 sm:columns-2 lg:columns-3">
      {list.map((p) => {
        // Search-only performers' pages don't open yet (RE-117): named, not linked.
        const artist = directory.byId.get(p.artistId);
        return (
          <li
            key={p.artistId}
            className="flex break-inside-avoid justify-between gap-3 py-1 text-sm"
          >
            {artist ? (
              <Link
                href={href('/[artistSlug]', { artistSlug: artist.slug })}
                className="min-w-0 truncate text-text-primary hover:underline"
              >
                {artist.name}
              </Link>
            ) : (
              <span className="min-w-0 truncate text-text-primary">
                {p.name ?? 'Unknown artist'}
              </span>
            )}
            <span className="shrink-0 text-text-muted tabular-nums">
              {simplePluralize('show', p.showCount)}
            </span>
          </li>
        );
      })}
    </ul>
  );

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title={`${collection.name} Collection`}
        meta={[span.length === 2 && span[0] !== span[1] ? span.join('–') : span[0]]}
        stats={[
          { label: 'Shows', value: numberFormat.format(collection.showCount) },
          { label: 'Artists', value: numberFormat.format(collection.artistCount) },
          { label: 'Years', value: numberFormat.format(years.length) },
        ]}
        actions={
          <Link
            href={href('/[artistSlug]', { artistSlug: collection.slug })}
            className="
              inline-flex items-center gap-1.5 rounded-lg border border-hairline px-3 py-1.5
              text-sm text-text-primary hover:bg-surface-hover
            "
          >
            Browse by Year ›
          </Link>
        }
      />

      {(collection.description || collection.links.length > 0) && (
        <section className="flex max-w-prose flex-col gap-3">
          {collection.description && (
            <p className="mb-0 text-base text-text-secondary">{collection.description}</p>
          )}
          {collection.links.length > 0 && (
            <ul role="list" className="m-0 flex list-none flex-col gap-1 p-0 text-sm">
              {collection.links.map((link) => (
                <li key={link.url}>
                  <a
                    href={link.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-accent hover:underline"
                  >
                    {link.label ?? link.url} ↗
                  </a>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <section aria-labelledby="performers" className="flex flex-col gap-3">
        <h2 id="performers" className="mb-0 text-2xl font-semibold text-text-primary">
          Performers
        </h2>
        {performerList(allPerformers ? byShows : byShows.slice(0, FIRST))}
        {!allPerformers && byShows.length > FIRST && (
          <Link
            href={href(
              '/collections/[collectionSlug]',
              { collectionSlug },
              collectionExploreSearchParams.buildSearchParams({ performers: 'all' })
            )}
            className="self-start text-sm text-text-secondary hover:text-text-primary"
          >
            Show All {numberFormat.format(byShows.length)} Performers
          </Link>
        )}
      </section>
    </div>
  );
}

export async function collectionMetadata(collectionSlug: string) {
  const collection = await collectionBySlug.get(collectionSlug).catch(() => undefined);
  return collection
    ? { title: `${collection.name} Collection`, description: collection.description }
    : {};
}
