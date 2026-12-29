import { Link } from '@timber-js/app/client';
import { href } from '@timber-js/app/routes';
import { collections } from '@/data/collections';
import Count from '@/ui/base/Count';
import PageHeader from '@/ui/base/PageHeader';

/** /collections: every collection the API lists, each opening its page (docs/collections.md). */
export default async function CollectionsIndex() {
  const list = (await collections.get()).filter((c) => c.visibility !== 'search_only');
  return (
    <div className="detail-page flex flex-col gap-6">
      <PageHeader title="Collections" />
      <ul
        role="list"
        className="m-0 flex list-none flex-col divide-y divide-hairline rounded-lg border border-hairline p-0"
      >
        {list.map((c) => (
          <li key={c.id} className="m-0 list-none">
            <Link
              href={href('/collections/[collectionSlug]', { collectionSlug: c.slug })}
              className="flex items-start justify-between gap-6 p-4 transition-colors hover:bg-surface-hover"
            >
              <div className="min-w-0">
                <h2 className="mb-1 text-base font-semibold text-text-primary">{c.name}</h2>
                {c.description && (
                  <p className="mb-0 max-w-prose text-sm text-pretty text-text-secondary">
                    {c.description}
                  </p>
                )}
              </div>
              <div className="shrink-0 text-right text-sm whitespace-nowrap text-text-muted tabular-nums">
                <Count unit="show" value={c.showCount} />
                <Count unit="artist" value={c.artistCount} />
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
