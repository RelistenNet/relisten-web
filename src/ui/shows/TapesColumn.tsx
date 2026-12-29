import { Link } from '@timber-js/app/client';
import { href } from '@timber-js/app/routes';
import { Fragment, type ReactNode } from 'react';
import cn from '@/lib/cn';
import {
  RECORDING_KIND_LABEL,
  recordingLink,
  notesFromRig,
  recordingPreview,
  type RecordingLink,
} from '@/lib/recordingNotes';
import { tapeQuery } from '@/lib/searchParams/sourceSearchParam';
import type { TapesShow, TapesSource } from '@/lib/showProjection';
import { createShowDate, durationToHHMMSS, simplePluralize } from '@/lib/utils';
import Column from '@/ui/base/Column';
import Tag from '@/ui/base/Tag';
import ClampedValue from '@/ui/shows/ClampedValue';
import RecordingBadge from '@/ui/shows/RecordingBadge';
import { SelectedTapeProvider, TapeLink } from '@/ui/shows/TapeLink';
import type { ShowDateProps } from '@/ui/shows/TrackList';

// A show's tapes, one card each. Rendered on the server; only the link that
// selects a tape (TapeLink) runs on the client.

/** Values this long, or on several lines, clamp to two lines with a toggle for the rest. */
const LONG_VALUE = 60;

type Row = { label: string; value: string };

/** The values' column of the card's grid; the only column below 15rem. */
const VALUE_COLUMN = 'col-start-2 @max-[15rem]:col-start-1';

/** Labels shortened to keep the labels' column narrow. */
const SHORT_LABEL: Record<string, string> = { Equipment: 'Equip.' };

/** The card's links and disclosures sit above the link that covers the card. */
const ABOVE_CARD = 'relative z-10';

export default function TapesColumn({
  hrefFor,
  tapeActions,
  variant = 'column',
  show,
  ...date
}: ShowDateProps & {
  show?: TapesShow;
  /** Where a tape's card links; the browse view's show by default. */
  hrefFor?: (source: TapesSource) => string;
  /** Per-tape controls beside its length (a heart); src/ui doesn't know what they do. */
  tapeActions?: (source: TapesSource) => ReactNode;
  /** 'panel' on the show page: styled like the page's tables (see Column). */
  variant?: 'column' | 'panel';
}) {
  const { artistSlug, year, month, day } = date;
  const showPath = artistSlug && year && month && day ? { artistSlug, year, month, day } : null;
  const showDate = showPath && createShowDate(year, month, day);
  // In the API's order, best first.
  const sources = show?.sources ?? [];

  return (
    // `#sources`: the show header's "Tape 1 of 5" (on phones, the column is further down).
    <Column id="sources" heading="Sources" className="tapes-column" variant={variant}>
      <SelectedTapeProvider ids={sources.map((s) => s.id)}>
        {sources.map((source, index) => {
          const cardHref =
            hrefFor?.(source) ??
            (showPath && href('/[artistSlug]/[year]/[month]/[day]', showPath, tapeQuery(source)));
          const reviewsHref =
            showPath && showDate && source.numReviews > 0
              ? `${href(
                  '/artists/[artistSlug]/shows/[showDate]',
                  { artistSlug: showPath.artistSlug, showDate },
                  tapeQuery(source)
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
              actions={tapeActions?.(source)}
            />
          );
        })}
      </SelectedTapeProvider>
    </Column>
  );
}

export function TapeCard({
  source,
  position,
  href: cardHref,
  reviewsHref,
  ratingFrom,
  variant,
  actions,
}: {
  source: TapesSource;
  /** "3 of 24", for the link's accessible name. */
  position: string;
  href?: string;
  reviewsHref?: string;
  /** Where the rating comes from, when it isn't the tape's own reviews. */
  ratingFrom?: string;
  variant: 'column' | 'panel';
  /** Controls beside its length, above the card's link. */
  actions?: ReactNode;
}) {
  const { kind, fields } = recordingPreview(source);
  const issues = source.recording?.issues ?? [];
  const notes = notesFromRig(source.taperNotes);
  // Issues and notes read as more credits, clamped like the rest. Notes start
  // where they describe the recording.
  const rows: Row[] = [
    ...fields.map(([label, value]): Row => ({ label, value })),
    ...(issues.length
      ? [
          {
            label: 'Issues',
            value: issues
              // Just the description: the kind (patch, defect) is for querying and
              // stats, and usually repeats what the description says.
              .map((i) => i.description)
              .join('\n'),
          },
        ]
      : []),
    ...(notes ? [{ label: 'Notes', value: notes }] : []),
  ];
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
          {/* Every card has a badge, so the header reads the same without a type. */}
          <RecordingBadge kind={kind} />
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
          {actions && <div className={cn(ABOVE_CARD, '-my-1 ml-auto shrink-0')}>{actions}</div>}
          <div className={cn(!actions && 'ml-auto', 'shrink-0 text-sm')}>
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

        {rows.length > 0 && (
          <dl className="col-span-full mt-1.5 grid grid-cols-subgrid items-start gap-y-1">
            {rows.map(({ label, value }) => {
              // The server's guess; where it can, the browser decides (ClampedValue).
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

        {/* The tape's page, in the values' column. */}
        <UpstreamLink
          {...recordingLink(source.links, source.upstreamIdentifier)}
          className={cn(VALUE_COLUMN, 'mt-1.5')}
        />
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
function UpstreamLink({
  url,
  name,
  identifier,
  label,
  className,
}: RecordingLink & { className?: string }) {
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
    // The tag fills its column, however short its text, and ends with an
    // ellipsis when the text doesn't fit.
    <div className={cn('flex min-w-0 py-1', className)}>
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
