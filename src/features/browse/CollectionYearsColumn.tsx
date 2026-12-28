import { Link } from '@timber-js/app/client';
import { href } from '@timber-js/app/routes';
import { simplePluralize } from '@/lib/utils';
import { collectionBySlug, collectionYears } from '@/data/collections';
import Column from '@/ui/base/Column';
import Count from '@/ui/base/Count';
import Row from '@/ui/base/Row';
import RowHeader from '@/ui/base/RowHeader';

/** A collection's years, each with how many shows and performers it has. */
export default async function CollectionYearsColumn({
  collectionSlug,
  activeYear,
}: {
  collectionSlug: string;
  activeYear?: string;
}) {
  const collection = await collectionBySlug.orDeny(collectionSlug);
  const years = await collectionYears.get(collection.id);
  return (
    <Column heading={collection.name}>
      {/* What the collection is, before its years: a few lines, the rest on its page. */}
      <div className="flex shrink-0 flex-col gap-2 border-b border-hairline p-3">
        {collection.description && (
          <p className="mb-0 line-clamp-3 text-sm text-text-secondary">{collection.description}</p>
        )}
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-text-muted tabular-nums">
          <span>
            {simplePluralize('show', collection.showCount)} ·{' '}
            {simplePluralize('artist', collection.artistCount)}
          </span>
          <Link
            href={href('/collections/[collectionSlug]', { collectionSlug })}
            className="text-accent hover:underline"
          >
            About This Collection ›
          </Link>
        </div>
      </div>
      <RowHeader>Years</RowHeader>
      {years.map(({ year, showCount, artistCount }) => (
        <Row
          key={year}
          href={href('/[artistSlug]/[year]', { artistSlug: collectionSlug, year })}
          active={year === activeYear}
        >
          <div className="tabular-nums">{year}</div>
          <div className="flex flex-col text-right text-xxs text-foreground-muted">
            <Count unit="show" value={showCount} />
            <Count unit="artist" value={artistCount} />
          </div>
        </Row>
      ))}
    </Column>
  );
}
