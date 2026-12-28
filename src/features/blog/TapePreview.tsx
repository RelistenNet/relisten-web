import { Link } from '@timber-js/app/client';
import { href } from '@timber-js/app/routes';
import { sourceQuery } from '@/lib/searchParams/sourceSearchParam';
import type { TapesSource } from '@/lib/showProjection';
import { durationToHHMMSS, simplePluralize } from '@/lib/utils';
import { TapeCard } from '@/ui/shows/TapesColumn';

interface Props {
  artistSlug: string;
  /** YYYY-MM-DD. */
  showDate: string;
  /** The show, for the caption. */
  title: string;
  venue: string;
  /** Given, not fetched: posts are rendered at build time. */
  source: TapesSource;
}

const LABEL = 'mb-2 text-xs text-foreground/50';

/** The tape as Relisten v6 showed it: its columns' markup, for the fields this kind of tape has. */
function OldTape({ source }: { source: TapesSource }) {
  const ratings = source.numRatings || source.numReviews;
  const fields: [label: string, value?: string][] = [
    ['Rating', `${source.avgRating.toFixed(2)} / ${simplePluralize('rating', ratings)}`],
    ['Taper', source.taper],
    ['Transferrer', source.transferrer],
    ['SHNID', source.upstreamIdentifier],
    ['Source', source.source],
    ['Lineage', source.lineage],
  ];
  return (
    <div className="px-4 py-2.5 text-foreground/60">
      <div>{durationToHHMMSS(source.duration)}</div>
      {fields.map(
        ([label, value]) =>
          value && (
            <div key={label} className="flex py-1 text-xs">
              <div className="min-w-12 truncate pr-2 text-foreground-muted">{label}:</div>
              <div className="truncate">{value}</div>
            </div>
          )
      )}
      {source.taperNotes && (
        <div className="flex py-1 text-xs">
          <div className="min-w-12 shrink-0 pr-2 text-foreground-muted">Taper Notes:</div>
          <details className="whitespace-pre-wrap">
            <summary>View Notes</summary>
            {source.taperNotes}
          </details>
        </div>
      )}
    </div>
  );
}

/** One tape's card in a post: as v6 had it, beside how its show page has it now. */
export default function TapePreview({ artistSlug, showDate, title, venue, source }: Props) {
  return (
    // Wider than the text where there's room, so the new card's lines fit.
    <figure className="my-10 lg:-mx-28">
      <div className="grid gap-x-4 gap-y-6 sm:grid-cols-2 lg:grid-cols-[1fr_27rem]">
        {/* As tall as the new card. */}
        <div className="flex min-w-0 flex-col">
          <div className={LABEL}>Before</div>
          <div className="grow rounded-lg border border-hairline">
            <OldTape source={source} />
          </div>
        </div>
        <div className="min-w-0">
          <div className={LABEL}>After</div>
          {/* The post underlines its links; the card's have none. Its last rule is this border. */}
          <div
            className="
              overflow-hidden rounded-lg border border-hairline bg-surface-raised
              [&_a]:no-underline [&>article]:border-b-0
            "
          >
            <TapeCard source={source} position="1 of 1" variant="panel" />
          </div>
        </div>
      </div>
      <figcaption className="mt-3 text-xs text-foreground/50">
        <Link
          href={href(
            '/artists/[artistSlug]/shows/[showDate]',
            { artistSlug, showDate },
            sourceQuery(source.id)
          )}
          className="text-foreground/70"
        >
          {title}
        </Link>{' '}
        &middot; {venue}
      </figcaption>
    </figure>
  );
}
