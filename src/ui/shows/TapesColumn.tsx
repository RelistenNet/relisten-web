import { Link } from '@timber-js/app/client';
import { href } from '@timber-js/app/routes';
import { Fragment } from 'react';
import cn from '@/lib/cn';
import {
  RECORDING_KIND_LABEL,
  recordingLink,
  recordingPreview,
  type RecordingLink,
} from '@/lib/recordingNotes';
import { sourceQuery } from '@/lib/searchParams/sourceSearchParam';
import type { TapesShow, TapesSource } from '@/lib/showProjection';
import { sortSources } from '@/lib/sortSources';
import { createShowDate, durationToHHMMSS, simplePluralize } from '@/lib/utils';
import Column from '@/ui/base/Column';
import Tag from '@/ui/base/Tag';
import { SelectedTapeProvider, TapeLink } from '@/ui/shows/TapeLink';
import type { ShowDateProps } from '@/ui/shows/TrackList';

// A show's tapes, one card each. Rendered on the server; only the link that
// selects a tape (TapeLink) runs on the client.

/** Values this long, or on several lines, clamp to three lines with a toggle for the rest. */
const LONG_VALUE = 90;

/** Labels shortened to keep the labels' column narrow. */
const SHORT_LABEL: Record<string, string> = { Equipment: 'Equip.' };

/** The card's links and disclosures sit above the link that covers the card. */
const ABOVE_CARD = 'relative z-10';

export default function TapesColumn({
  hrefFor,
  variant = 'column',
  show,
  ...date
}: ShowDateProps & {
  show?: TapesShow;
  /** Where a tape's card links; the browse view's show by default. */
  hrefFor?: (source: TapesSource) => string;
  /** 'panel' on the show page: styled like the page's tables (see Column). */
  variant?: 'column' | 'panel';
}) {
  const { artistSlug, year, month, day } = date;
  const showPath = artistSlug && year && month && day ? { artistSlug, year, month, day } : null;
  const showDate = showPath && createShowDate(year, month, day);
  const sources = sortSources(show?.sources ?? []);

  return (
    <Column heading="Sources" className="tapes-column" variant={variant}>
      <SelectedTapeProvider ids={sources.map((s) => s.id)}>
        {sources.map((source, index) => {
          const cardHref =
            hrefFor?.(source) ??
            (showPath &&
              href('/[artistSlug]/[year]/[month]/[day]', showPath, sourceQuery(source.id)));
          const reviewsHref =
            showPath && showDate && source.numReviews > 0
              ? `${href(
                  '/artists/[artistSlug]/shows/[showDate]',
                  { artistSlug: showPath.artistSlug, showDate },
                  sourceQuery(source.id)
                )}#reviews`
              : undefined;
          return (
            <TapeCard
              key={source.id}
              source={source}
              position={`${index + 1} of ${sources.length}`}
              href={cardHref || undefined}
              reviewsHref={reviewsHref}
              ratingFrom={artistSlug === 'phish' ? 'Phish.net' : undefined}
              variant={variant}
            />
          );
        })}
      </SelectedTapeProvider>
    </Column>
  );
}

function TapeCard({
  source,
  position,
  href: cardHref,
  reviewsHref,
  ratingFrom,
  variant,
}: {
  source: TapesSource;
  /** "3 of 24", for the link's accessible name. */
  position: string;
  href?: string;
  reviewsHref?: string;
  /** Where the rating comes from, when it isn't the tape's own reviews. */
  ratingFrom?: string;
  variant: 'column' | 'panel';
}) {
  const { kind, fields, excerpt } = recordingPreview(source);
  const issues = source.recording?.issues ?? [];
  const duration = durationToHHMMSS(source.duration);
  const kindLabel = kind ? RECORDING_KIND_LABEL[kind] : 'Recording';

  const rated = source.avgRating > 0;

  return (
    <article
      className={cn(
        `
          @container relative border-b border-hairline py-2 pr-2 pl-4 text-xs leading-tight
          tabular-nums hover:bg-surface-hover has-[[data-pending]]:opacity-70
          has-[a[aria-current]]:bg-accent/10 has-[a[aria-current]]:hover:bg-accent/15
        `,
        variant === 'panel' && 'py-2.5 pr-3'
      )}
    >
      {/* One grid for the header and the credits: the type sits in the labels'
          column, right-aligned like them, and the rating starts where the values do.
          Below 15rem it's one column, and everything aligns left. */}
      <div className="grid grid-cols-[auto_1fr] items-center gap-x-3 @max-[15rem]:grid-cols-1">
        <div className="flex justify-end @max-[15rem]:justify-start">
          {kind && (
            <Tag variant="neutral" className="ml-0">
              <abbr title={kindLabel} className="no-underline">
                {kind}
              </abbr>
            </Tag>
          )}
        </div>
        <div className="flex min-w-0 items-center gap-x-3">
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
            {source.isRemaster && (
              <Tag variant="neutral" className="ml-0">
                Remaster
              </Tag>
            )}
            {(rated || reviewsHref) && (
              <div className="flex items-center gap-1.5 text-foreground-muted">
                {rated && <Rating source={source} from={ratingFrom} />}
                {rated && reviewsHref && <span aria-hidden>·</span>}
                {reviewsHref && (
                  <Link href={reviewsHref} className={cn(ABOVE_CARD, 'hover:text-foreground')}>
                    {simplePluralize('Review', source.numReviews)} ›
                  </Link>
                )}
              </div>
            )}
          </div>
          <div className="ml-auto shrink-0 text-sm">
            {cardHref ? (
              <TapeLink
                sourceId={source.id}
                href={cardHref}
                label={[kindLabel, source.isRemaster && 'remaster', duration, `tape ${position}`]
                  .filter(Boolean)
                  .join(', ')}
              >
                {duration}
              </TapeLink>
            ) : (
              <span className="font-medium">{duration}</span>
            )}
          </div>
        </div>

        {fields.length > 0 && (
          <dl className="col-span-full mt-1.5 grid grid-cols-subgrid items-start gap-y-1">
            {fields.map(([label, value]) => {
              const long = value.length > LONG_VALUE || value.includes('\n');
              return (
                <Fragment key={label}>
                  {/* Right against the value beside it; left when stacked above it. */}
                  <dt className="text-right text-foreground-muted @max-[15rem]:text-left">
                    {label in SHORT_LABEL ? (
                      <abbr title={label} className="no-underline">
                        {SHORT_LABEL[label]}
                      </abbr>
                    ) : (
                      label
                    )}
                  </dt>
                  <dd className="min-w-0 wrap-anywhere whitespace-pre-line">
                    {long ? <ClampedValue value={value} /> : value}
                  </dd>
                </Fragment>
              );
            })}
          </dl>
        )}
      </div>

      {excerpt && (
        <p className="mt-1.5 line-clamp-5 wrap-anywhere whitespace-pre-line">{excerpt}</p>
      )}

      {/* Notes and Issues, then the tape's page at the right. An open toggle takes its own row below. */}
      <div className="mt-1.5 flex flex-wrap items-center gap-x-3">
        {source.taperNotes && (
          <Disclosure summary="Notes">
            <div className="wrap-anywhere whitespace-pre-wrap">{source.taperNotes}</div>
          </Disclosure>
        )}
        {issues.length > 0 && (
          <Disclosure summary={simplePluralize('Issue', issues.length)}>
            <ul className="list-disc pl-4">
              {issues.map((issue) => (
                <li key={issue.description}>
                  {issue.kind && (
                    <span className="text-foreground-muted capitalize">{issue.kind}: </span>
                  )}
                  {issue.description}
                </li>
              ))}
            </ul>
          </Disclosure>
        )}
        <UpstreamLink {...recordingLink(source.links, source.upstreamIdentifier)} />
      </div>
    </article>
  );
}

function Rating({ source, from }: { source: TapesSource; from?: string }) {
  const count = source.numRatings || source.numReviews || 0;
  return (
    <span
      title={`${from ? `${from} rating` : 'Average rating'} from ${simplePluralize('rating', count)}`}
    >
      {from && `${from} `}★ {source.avgRating.toFixed(2)}
    </span>
  );
}

/** The identifier as a tag, like the show header's venue. */
const CHIP = `
  flex w-full min-w-0 items-center justify-between gap-1 rounded bg-text-primary/5 px-1.5 py-1
  text-xxs
  text-text-primary transition-colors
`;

/** The tape's page upstream, by its identifier. Plain text when there's no page. */
function UpstreamLink({ url, name, identifier, label }: RecordingLink) {
  const text = identifier || label;
  if (!text) return null;
  const tag = (
    <>
      <span className="truncate">{text}</span>
      {url && (
        <span aria-hidden className="text-foreground-muted">
          ↗
        </span>
      )}
    </>
  );
  return (
    // The tag fills the rest of the line, however short its text (a zero basis,
    // so it never wraps alone), and ends with an ellipsis when the text doesn't fit.
    <div className="flex min-w-0 flex-1 basis-0 py-1">
      {url ? (
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          title={text}
          aria-label={[name ? `View on ${name}` : label, identifier].filter(Boolean).join(', ')}
          className={cn(ABOVE_CARD, CHIP, 'hover:bg-text-primary/10')}
        >
          {tag}
        </a>
      ) : (
        <span title={text} className={cn(CHIP, 'text-foreground-muted')}>
          {tag}
        </span>
      )}
    </div>
  );
}

/** Three lines of a long value; the value itself toggles the rest. */
function ClampedValue({ value }: { value: string }) {
  return (
    <details className={cn(ABOVE_CARD, 'group')}>
      <summary className="cursor-pointer list-none [&::-webkit-details-marker]:hidden">
        <span className="line-clamp-3 group-open:line-clamp-none">{value}</span>
        <span aria-hidden className="text-foreground-muted group-open:hidden hover:text-foreground">
          More
        </span>
        <span
          aria-hidden
          className="hidden text-foreground-muted group-open:inline hover:text-foreground"
        >
          Less
        </span>
      </summary>
    </details>
  );
}

function Disclosure({ summary, children }: { summary: string; children: React.ReactNode }) {
  return (
    <details className={cn(ABOVE_CARD, 'max-w-full open:order-last open:basis-full')}>
      <summary className="cursor-pointer py-1 text-foreground-muted hover:text-foreground">
        {summary}
      </summary>
      <div className="pb-1">{children}</div>
    </details>
  );
}
