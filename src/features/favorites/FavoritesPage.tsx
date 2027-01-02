import { Link } from '@timber-js/app/client';
import { href } from '@timber-js/app/routes';
import { redirect } from '@timber-js/app/server';
import { HeartIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import {
  denyIfLibraryUnavailable,
  getFavoriteSnapshot,
  getLibraryView,
  type LibraryEntry,
  type LibraryShow,
} from '@/data/library';
import type { FavoriteTarget } from '@/domain/favorites';
import FavoriteButton from '@/favorites/FavoriteButton';
import { signInHref } from '@/lib/searchParams/sessionSearchParams';
import { tapeQuery } from '@/lib/searchParams/sourceSearchParam';
import { numberFormat, simplePluralize, splitShowDate } from '@/lib/utils';
import PageHeader from '@/ui/base/PageHeader';
import { formatShowDate } from '@/ui/shows/stats';

// Favorites (docs/favorites.md): everything the listener has favorited, here or
// in the apps, by kind. Read from the server's snapshot each time; a heart
// taken out here shows at once, and the row goes on the next visit.

const SECTION_TITLE = 'mb-2 text-lg font-bold';

export default async function FavoritesPage() {
  const snapshot = await getFavoriteSnapshot().catch(denyIfLibraryUnavailable);
  if (!snapshot) redirect(signInHref(href('/favorites')));
  const view = await getLibraryView(snapshot);
  const count =
    view.artists.length +
    view.shows.length +
    view.songs.length +
    view.venues.length +
    view.tours.length;

  return (
    <div className="detail-page flex flex-col gap-8">
      <PageHeader
        title="Favorites"
        meta={[
          count > 0 ? simplePluralize('favorite', count) : undefined,
          'Synced with the Relisten apps',
        ]}
      />
      {count === 0 && (
        <p className="text-text-muted">
          Nothing here yet. Tap{' '}
          <HeartIcon className="inline size-4 align-text-bottom" aria-label="the heart" /> on an
          artist, a show, a tape, a song or a venue to add it to your favorites.
        </p>
      )}
      <Section title="Artists" items={view.artists}>
        {(e) => (
          <Item target={e.target} name={e.name ?? ''} href={artistHref(e)}>
            {e.name}
          </Item>
        )}
      </Section>
      <Section title="Shows" items={view.shows}>
        {(s) => <ShowItem show={s} />}
      </Section>
      <Section title="Songs" items={view.songs}>
        {(e) => (
          <Item
            target={e.target}
            name={e.name ?? ''}
            href={
              e.artistSlug && e.slug
                ? href('/artists/[artistSlug]/songs/[songSlug]', {
                    artistSlug: e.artistSlug,
                    songSlug: e.slug,
                  })
                : undefined
            }
            detail={e.artistName}
          >
            {e.name}
          </Item>
        )}
      </Section>
      <Section title="Venues" items={view.venues}>
        {(e) => (
          <Item
            target={e.target}
            name={e.name ?? ''}
            href={e.slug ? href('/venues/[venueSlug]', { venueSlug: e.slug }) : undefined}
            detail={[e.detail, e.artistName].filter(Boolean).join(' · ')}
          >
            {e.name}
          </Item>
        )}
      </Section>
      {/* The web has no tour pages: a tour links to its artist. */}
      <Section title="Tours" items={view.tours}>
        {(e) => (
          <Item
            target={e.target}
            name={e.name ?? ''}
            href={artistHref(e)}
            detail={[e.artistName, e.detail].filter(Boolean).join(' · ')}
          >
            {e.name}
          </Item>
        )}
      </Section>
      {view.unavailable.length > 0 && (
        <p className="text-sm text-text-muted">
          {numberFormat.format(view.unavailable.length)}{' '}
          {view.unavailable.length === 1 ? 'favorite isn’t' : 'favorites aren’t'} in the catalog
          anymore, or can only be seen in the apps.
        </p>
      )}
    </div>
  );
}

const artistHref = (e: LibraryEntry) =>
  e.artistSlug ? href('/artists/[artistSlug]', { artistSlug: e.artistSlug }) : undefined;

function Section<T>({
  title,
  items,
  children,
}: {
  title: string;
  items: T[];
  children: (item: T) => ReactNode;
}) {
  if (items.length === 0) return null;
  return (
    <section aria-label={title}>
      <h2 className={SECTION_TITLE}>
        {title} <span className="font-normal text-text-muted">{items.length}</span>
      </h2>
      <ul className="divide-y divide-hairline rounded-lg border border-hairline">
        {items.map((item, i) => (
          <li key={i} className="ml-0 list-none">
            {children(item)}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Item({
  target,
  also,
  name,
  href: to,
  detail,
  children,
}: {
  target: FavoriteTarget;
  also?: FavoriteTarget[];
  name: string;
  href?: string;
  detail?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex items-center gap-3 px-3 py-2">
      <div className="min-w-0 flex-1">
        {to ? (
          <Link href={to} className="font-medium hover:underline">
            {children}
          </Link>
        ) : (
          <span className="font-medium">{children}</span>
        )}
        {detail && <div className="truncate text-sm text-text-muted">{detail}</div>}
      </div>
      <FavoriteButton target={target} also={also} name={name} />
    </div>
  );
}

/**
 * A show, favorited itself or through its tapes or tracks. Its heart takes all
 * of them out, as a show page's does; put back, it saves the tape (or the show).
 */
function ShowItem({ show: s }: { show: LibraryShow }) {
  const showTarget: FavoriteTarget = { kind: 'show', id: s.show.id };
  const target = s.sources[0] ?? showTarget;
  const also = [showTarget, ...s.sources, ...s.tracks.map((t) => t.target)];
  const date = formatShowDate(s.show.date);
  const showHref = s.artistSlug
    ? href(
        '/artists/[artistSlug]/shows/[showDate]',
        { artistSlug: s.artistSlug, showDate: s.show.date },
        s.sources[0] ? tapeQuery({ id: s.sources[0].id }) : undefined
      )
    : undefined;
  const name = [s.artistName, date].filter(Boolean).join(' ');
  return (
    <>
      <Item
        target={target}
        also={also}
        name={name}
        href={showHref}
        detail={[s.artistName, s.show.venue?.name, s.show.venue?.location]
          .filter(Boolean)
          .join(' · ')}
      >
        {date}
      </Item>
      {s.tracks.length > 0 && (
        <ul className="pb-2 pl-6">
          {s.tracks.map((t) => (
            <li key={t.target.id} className="ml-0 list-none">
              <Item
                target={t.target}
                name={t.name ?? 'this track'}
                href={
                  s.artistSlug && t.songSlug
                    ? href('/[artistSlug]/[year]/[month]/[day]/[songSlug]', {
                        artistSlug: s.artistSlug,
                        ...splitShowDate(s.show.date),
                        songSlug: t.songSlug,
                      })
                    : undefined
                }
              >
                {t.name ?? 'Untitled track'}
              </Item>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
