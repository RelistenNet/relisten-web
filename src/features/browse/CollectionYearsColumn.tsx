import { href } from '@timber-js/app/routes';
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
      <RowHeader>Years</RowHeader>
      {years.map(({ year, showCount, artistCount }) => (
        <Row
          key={year}
          href={href('/collections/[collectionSlug]/[year]', { collectionSlug, year })}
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
