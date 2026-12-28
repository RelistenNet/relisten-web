import { StarIcon } from 'lucide-react';
import { Suspense } from 'react';
import { sourceReviews } from '@/data/reviews';
import type { Source, SourceReview } from '@/domain/types';
import { numberFormat } from '@/lib/utils';

// A tape's reviews, under its track list. Upstream dates are when Relisten
// imported a review, not when it was written, so none are shown.

/** Reviews shown before "Show more". */
const FIRST = 10;

/**
 * The section and its heading render with the page, so a link to `#reviews`
 * finds its target as soon as the navigation renders (timber scrolls to the
 * fragment then, and to the top when nothing matches). The reviews stream in
 * after the tracks (a busy tape has hundreds), and their fallback holds a
 * screen of height so that scroll can reach the heading.
 */
export default function Reviews({ source }: { source: Source }) {
  return (
    <section aria-labelledby="reviews" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id="reviews" className="mb-0 scroll-mt-4 text-2xl font-semibold text-text-primary">
          Reviews
        </h2>
        <Suspense fallback={null}>
          <Summary source={source} />
        </Suspense>
      </div>
      {/* A screen of room while the reviews load, so a jump to #reviews can bring
          the heading to the top before there's anything under it. */}
      <Suspense fallback={<div aria-hidden className="min-h-svh" />}>
        <ReviewLists source={source} />
      </Suspense>
    </section>
  );
}

async function Summary({ source }: { source: Source }) {
  const reviews = await sourceReviews.get(source.id);
  if (reviews.length === 0) return null;
  const ratings = source.numRatings || source.numReviews;
  // Where they were imported from: the tape's link flagged for its reviews.
  const from = source.links.find((l) => l.forReviews && l.url && /^https?:\/\//i.test(l.url));
  const fromName = from && (from.provider ?? (from.url ? new URL(from.url).hostname : undefined));

  return (
    <p className="mb-0 text-sm text-text-muted tabular-nums">
      {source.avgRating > 0 && (
        <>
          <StarIcon
            size={14}
            className="mr-1 inline-block fill-current align-[-2px] text-amber-500"
            aria-hidden
          />
          <span className="font-medium text-text-primary">{source.avgRating.toFixed(2)}</span>{' '}
          average
          {ratings ? ` of ${numberFormat.format(ratings)} ratings` : ''}
          <span aria-hidden> · </span>
        </>
      )}
      {numberFormat.format(reviews.length)} {reviews.length === 1 ? 'review' : 'reviews'}
      {from?.url && fromName && (
        <>
          {' from '}
          <a
            href={from.url}
            target="_blank"
            rel="noreferrer"
            className="text-text-secondary underline-offset-2 hover:text-text-primary hover:underline"
          >
            {fromName}
          </a>
        </>
      )}
    </p>
  );
}

async function ReviewLists({ source }: { source: Source }) {
  // Deduped with Summary's read by the resource.
  const reviews = await sourceReviews.get(source.id);
  if (reviews.length === 0) {
    return <p className="mb-0 text-sm text-text-muted">No written reviews.</p>;
  }
  return (
    <>
      <ReviewList reviews={reviews.slice(0, FIRST)} />
      {reviews.length > FIRST && (
        <details className="group">
          <summary className="cursor-pointer text-sm text-text-secondary group-open:hidden hover:text-text-primary">
            Show {numberFormat.format(reviews.length - FIRST)} more
          </summary>
          <ReviewList reviews={reviews.slice(FIRST)} />
        </details>
      )}
    </>
  );
}

function ReviewList({ reviews }: { reviews: SourceReview[] }) {
  return (
    <ul role="list" className="flex flex-col divide-y divide-hairline">
      {reviews.map((review) => (
        <li key={review.id} className="flex flex-col gap-2 py-3">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h3
              className={`mb-0 min-w-0 text-lg font-medium text-text-primary ${!review.title && review.author ? 'italic' : ''}`}
            >
              {review.title ?? review.author ?? 'Untitled'}
            </h3>
            {review.title && review.author && (
              <span className="text-sm text-text-muted italic">
                by <span className="text-accent">{review.author}</span>
              </span>
            )}
          </div>
          <p className="mb-0 text-sm break-words whitespace-pre-line text-text-secondary">
            {review.body}
          </p>
          {review.rating !== undefined && <Rating rating={review.rating} />}
        </li>
      ))}
    </ul>
  );
}

function Rating({ rating }: { rating: number }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1 text-base text-text-muted tabular-nums">
      <StarIcon size={16} className="fill-current text-amber-500" aria-hidden />
      {rating}/10
    </span>
  );
}
