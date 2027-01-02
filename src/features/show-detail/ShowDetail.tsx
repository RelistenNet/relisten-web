import { href } from '@timber-js/app/routes';
import { Link } from '@timber-js/app/client';
import { deny } from '@timber-js/app/server';
import { ExternalLinkIcon, LibraryIcon, MapPinIcon } from 'lucide-react';
import type { SourceLink } from '@/domain/types';
import { findArtistBySlug } from '@/data/artists';
import cn from '@/lib/cn';
import { SongQueueProvider } from '@/player/SongQueue';
import { fromSourceParam } from '@/lib/sourceParam';
import { tapeQuery } from '@/lib/searchParams/sourceSearchParam';
import { splitShowDate } from '@/lib/utils';
import { showLabel, songRowItem } from '@/player/queue/items';
import { showFavorite } from '@/domain/favorites';
import FavoriteButton from '@/favorites/FavoriteButton';
import ArtistCover from '@/ui/base/ArtistCover';
import PageHeader from '@/ui/base/PageHeader';
import { artistListCrumbs } from '@/ui/base/crumbs';
import { formatShowDate } from '@/ui/shows/stats';
import DataTable from '@/ui/table/DataTable';
import { durationToHHMMSS } from '@/lib/utils';
import { PlayTrackRow } from '@/player/PlayTrackButton';
import { ShowQueueActions } from '@/player/QueueButtons';
import { toTableState, type TableParams } from '@/ui/table/params';
import { queryTable } from '@/ui/table/query';
import { lengthColumn, playColumn, queueColumn, titleColumn } from './columns';
import { loadShowDetail, trackRows } from './load';
import Reviews from './Reviews';
import SourcesColumn from './SourcesColumn';
import { SHOW_FILTER_IDS, showSearchParams, showTrackSpec, type ShowTrackRow } from './spec';

// A show: its date and venue under the artist, then one tape's tracks in play order and its reviews.

export default async function ShowDetail({
  artistSlug,
  showDate,
}: {
  artistSlug: string;
  showDate: string;
}) {
  const [{ show, row, sources }, artist, params] = await Promise.all([
    loadShowDetail(artistSlug, showDate),
    findArtistBySlug(artistSlug),
    showSearchParams.get(),
  ]);
  if (!artist) deny(404);

  // `?source=` picks the tape; the top-sorted one otherwise, as on the browse view.
  const wanted = fromSourceParam((params as TableParams).source as string | undefined);
  const source = sources.find((s) => s.id === wanted) ?? sources[0];
  const rows = source ? trackRows(row, source) : [];

  const result = queryTable(rows, showTrackSpec, {
    ...toTableState(params, SHOW_FILTER_IDS),
    // Always play order: a stray `?sort=` (e.g. `-position`) doesn't reorder the tape.
    sort: undefined,
  });
  // A row's play button queues the tracks on screen, in table order.
  const visibleItems = result.rows.flatMap((r) => songRowItem(r) ?? []);
  const pathname = href('/artists/[artistSlug]/shows/[showDate]', { artistSlug, showDate });

  const venue = show.venue;

  return (
    <div className="detail-page flex flex-col gap-6">
      <PageHeader
        crumbs={artistListCrumbs(artist, 'shows')}
        cover={<ArtistCover artist={artist} />}
        title={formatShowDate(show.date)}
        meta={[venue?.name && <VenuePill key="venue" artistSlug={artistSlug} venue={venue} />]}
        actions={
          source && (
            <>
              <FavoriteButton
                {...showFavorite(show.id, source.id, sources)}
                name={showLabel(row.artistName, show.date)}
                variant="action"
              />
              <ExternalLinks links={source.links} />
            </>
          )
        }
      />

      {/* The tracks, with the show's tapes beside them as in the browse view; stacked below lg. */}
      {/* The show's buttons sit above both columns, so the tracks and tapes start level. */}
      <SongQueueProvider label={showLabel(row.artistName, show.date)} items={visibleItems}>
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <ShowQueueActions />
            {/* The same show and tape in the column browser. */}
            <Link
              href={href(
                '/[artistSlug]/[year]/[month]/[day]',
                { artistSlug, ...splitShowDate(showDate) },
                tapeQuery(source)
              )}
              className="
            inline-flex items-center gap-1.5 rounded-lg border border-hairline px-3 py-1.5 text-sm
            font-medium text-text-primary transition-colors hover:bg-surface-hover
          "
            >
              <LibraryIcon className="size-4 text-text-muted" aria-hidden />
              View show in &lsquo;Browse&rsquo;
            </Link>
          </div>
          {/* minmax(0,…) at every width: an auto column would grow to the tapes' untruncated text. */}
          <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
            <DataTable<ShowTrackRow>
              pathname={pathname}
              params={params}
              spec={showTrackSpec}
              result={result}
              columns={[playColumn, titleColumn, lengthColumn, queueColumn]}
              rowKey={(r) => r.id}
              // A row click plays its track; the song pages are in its menu.
              rowAction={(r) => r.track && <PlayTrackRow row={r} track={r.track} />}
              groupBy={(r) =>
                r.set
                  ? {
                      key: r.set.id,
                      label: r.set.name,
                      detail: r.set.duration ? durationToHHMMSS(Math.round(r.set.duration)) : null,
                    }
                  : null
              }
              noun="song"
              controls={false}
            />
            {/* On lg, size-contained so the row takes the tracks' height alone: the tapes stretch to
            it at most, sticky under the 50px nav bar and the page's margin, and scroll past it.
            At least 20rem, so a short show (one track) still shows a few tapes. */}
            <div className="lg:min-h-80 lg:contain-[size]">
              <div
                className="
              flex flex-col overflow-hidden rounded-xl border border-hairline
              bg-text-primary/1.5 shadow-sm
              lg:sticky lg:top-6 lg:max-h-[min(100%,calc(100dvh-50px-3rem))]
              [&_.relisten-column]:min-h-0
            "
              >
                <SourcesColumn
                  artistSlug={artistSlug}
                  showDate={showDate}
                  sources={sources.map((s) => ({ ...s, sets: [] }))}
                />
              </div>
            </div>
          </div>
        </div>
      </SongQueueProvider>

      {/* Its heading renders with the page; the reviews stream in after the tracks. */}
      {source && source.numReviews > 0 && <Reviews source={source} />}
    </div>
  );
}

/** The venue and its location, linking to the venue's page for this artist (as in the browse view's show header). */
function VenuePill({
  artistSlug,
  venue,
}: {
  artistSlug: string;
  venue: { name?: string; slug?: string; location?: string };
}) {
  const label = [venue.name, venue.location].filter(Boolean).join(', ');
  const content = (
    <>
      <MapPinIcon className="size-3.5 shrink-0 text-text-muted" aria-hidden />
      <span className="truncate">{venue.name}</span>
      {venue.location && (
        <span className="shrink-0 text-text-muted">
          <span aria-hidden>· </span>
          {venue.location}
        </span>
      )}
    </>
  );
  // Inline in the meta line under the title.
  const className = `
    inline-flex max-w-full min-w-0 items-center gap-1 self-start rounded bg-text-primary/5 px-2
    py-0.5 align-middle text-sm text-text-primary transition-colors
  `;
  return venue.slug ? (
    <Link
      href={href('/artists/[artistSlug]/venues/[venueSlug]', {
        artistSlug,
        venueSlug: venue.slug,
      })}
      title={label}
      className={cn(className, 'hover:bg-text-primary/10')}
    >
      {content}
    </Link>
  ) : (
    <span className={className} title={label}>
      {content}
    </span>
  );
}

export async function showDetailMetadata({
  artistSlug,
  showDate,
}: {
  artistSlug: string;
  showDate: string;
}) {
  const detail = await loadShowDetail(artistSlug, showDate).catch(() => null);
  if (!detail) return {};
  const { show, row } = detail;
  return {
    title: [formatShowDate(show.date), show.venue?.name, row.artistName]
      .filter(Boolean)
      .join(' | '),
  };
}

/** The tape's pages elsewhere (phish.in, archive.org, phish.net), as the browse view lists them. */
function ExternalLinks({ links }: { links: SourceLink[] }) {
  // Upstream data: only web links, never a `javascript:` one.
  const shown = links.flatMap((l) =>
    l.url && /^https?:\/\//i.test(l.url) ? [{ url: l.url, label: l.label }] : []
  );
  if (!shown.length) return null;
  return (
    <>
      {shown.map((link) => (
        <a
          key={link.url}
          href={link.url}
          target="_blank"
          rel="noreferrer"
          className="
              inline-flex items-center gap-1.5 rounded-lg border border-hairline px-3 py-1.5 text-sm
              text-text-primary transition-colors hover:bg-surface-hover
            "
        >
          {link.label || new URL(link.url).hostname}
          <ExternalLinkIcon className="size-3.5 text-text-muted" aria-hidden />
        </a>
      ))}
    </>
  );
}
