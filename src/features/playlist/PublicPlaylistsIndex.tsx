import { tz } from '@date-fns/tz';
import { differenceInCalendarDays, formatDistanceToNowStrict } from 'date-fns';
import { Fragment } from 'react';
import { Link } from '@timber-js/app/client';
import { href } from '@timber-js/app/routes';
import { deny, redirect } from '@timber-js/app/server';
import {
  ArchiveIcon,
  BanIcon,
  GlobeIcon,
  HeartIcon,
  ListMusicIcon,
  LockIcon,
  type LucideIcon,
  PlusIcon,
} from 'lucide-react';
import { findArtistBySlug } from '@/data/artists';
import {
  denyIfUnavailable,
  followedPlaylistRows,
  getPlaylistLibrary,
  getPublicPlaylistPage,
  ownPlaylistRows,
  type OwnPlaylistStatus,
  type PlaylistListArtist,
  type PlaylistListRow,
  type PublicPlaylistSort,
} from '@/data/playlists';
import {
  followingPlaylistsHref,
  myPlaylistsHref,
  publicPlaylistsSearchParams,
} from '@/lib/searchParams/publicPlaylistsSearchParams';
import { signInHref } from '@/lib/searchParams/sessionSearchParams';
import { sessionCookie } from '@/lib/session/sessionCookie';
import { numberFormat } from '@/lib/utils';
import { PlayPlaylistButton } from '@/player/QueueButtons';
import ArtistCover from '@/ui/base/ArtistCover';
import PageHeader from '@/ui/base/PageHeader';
import { ALL_ARTISTS_CRUMB, artistCrumb } from '@/ui/base/crumbs';
import DataTable from '@/ui/table/DataTable';
import type { TableResult, TableSpec } from '@/ui/table/query';
import type { Column } from '@/ui/table/types';
import { readableDuration } from './PlaylistArticle';
import PlaylistScopeTabs from './PlaylistScopeTabs';

// The playlists listing, one table for every view: every published playlist
// (/playlists), those with an artist's tracks (/artists/phish/playlists), or
// the signed-in listener's own (?scope=mine), or the published ones they follow
// (?scope=following). Published ones come a page at a time from the User
// Service, sorted and paged there; the listener's own and followed ones come
// from their library, whole. A column shows only where its source has the
// field: their own have no creator (it’s them); followed ones have only the
// name, creator, plays and followers.

/** The sortable columns, by the User Service sort each one is. */
const API_SORTS: Record<string, PublicPlaylistSort> = {
  updated: 'recent',
  plays: 'plays',
  followers: 'followers',
};

// The DataTable reads which columns sort from the spec's keys; the rows arrive
// sorted, so its accessors are never called.
const spec: TableSpec<PlaylistListRow> = {
  sorts: {
    updated: (p) => p.updatedAt,
    plays: (p) => p.recentPlayCount,
    followers: (p) => p.followerCount,
  },
  defaultSort: { id: 'plays', dir: 'desc' },
  searchText: () => '',
  filters: [],
  pageSize: 50,
};

const dateFormat = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
});

const STATUS: Record<OwnPlaylistStatus, { label: string; icon: LucideIcon }> = {
  'published': { label: 'Published', icon: GlobeIcon },
  'private': { label: 'Private', icon: LockIcon },
  'archived': { label: 'Archived', icon: ArchiveIcon },
  'taken-down': { label: 'Taken Down', icon: BanIcon },
};

const playlistHref = (p: PlaylistListRow) =>
  href('/playlists/[playlist]', { playlist: p.playlist });
/** "—" where the count doesn't apply (not public); a zero dimmed, so the real counts stand out. */
const count = (n: number | undefined) =>
  n === undefined ? (
    '—'
  ) : n === 0 ? (
    <span className="text-text-muted/40">0</span>
  ) : (
    numberFormat.format(n)
  );

/** In calendar days: "Today", "Yesterday", "3 days ago", then months and years; the date on hover. */
const updated = (iso: string) => {
  const date = new Date(iso);
  // UTC days, as the date on hover is.
  const days = differenceInCalendarDays(new Date(), date, { in: tz('UTC') });
  const label =
    days <= 0
      ? 'Today'
      : days === 1
        ? 'Yesterday'
        : days < 30
          ? `${days} days ago`
          : formatDistanceToNowStrict(date, { addSuffix: true, roundingMethod: 'floor' });
  return (
    <time dateTime={iso} title={dateFormat.format(date)}>
      {label}
    </time>
  );
};

/** The main artist's cover, or a plain one while it names no artists. */
function PlaylistCover({ artists }: { artists?: PlaylistListArtist[] }) {
  const main = artists?.[0];
  if (main) return <ArtistCover artist={main} size="sm" />;
  return (
    <div
      aria-hidden
      className="flex size-10 shrink-0 items-center justify-center rounded-md bg-surface-hover text-text-muted"
    >
      <ListMusicIcon className="size-4" />
    </div>
  );
}

/** How many artists a row names before "+N". */
const SHOWN_ARTISTS = 2;

/**
 * The first artists, then how many more (all named on hover). `linked`: each
 * name links to the artist's playlists; not on phones, where the row's own
 * link is the tap target.
 */
function ArtistList({ artists, linked }: { artists: PlaylistListArtist[]; linked?: boolean }) {
  const rest = artists.length - SHOWN_ARTISTS;
  return (
    <span title={artists.map((a) => a.name).join(', ')}>
      {artists.slice(0, SHOWN_ARTISTS).map((a, i) => (
        <Fragment key={a.slug}>
          {i > 0 && ', '}
          {linked ? (
            <Link
              href={href('/artists/[artistSlug]/playlists', { artistSlug: a.slug })}
              className="hover:underline"
            >
              {a.name}
            </Link>
          ) : (
            a.name
          )}
        </Fragment>
      ))}
      {rest > 0 && <span className="text-text-muted"> +{rest}</span>}
    </span>
  );
}

const columns: Column<PlaylistListRow>[] = [
  // Play the whole playlist from the top, as a show table's rows play their show.
  {
    id: 'play',
    // Just the button: no padding after it, so it sits close to the cover.
    width: 'w-11',
    cellClassName: 'pr-0',
    label: 'Play',
    srOnlyLabel: true,
    cell: (p) => (
      <PlayPlaylistButton playlist={p.playlist} playlistId={p.playlistId} name={p.name} />
    ),
  },
  {
    id: 'name',
    label: 'Playlist',
    cell: (p) => {
      return (
        <span className="flex min-w-0 items-center gap-3">
          <PlaylistCover artists={p.artists} />
          <span className="flex min-w-0 flex-col">
            <span className="flex min-w-0 items-center gap-1.5">
              <Link href={playlistHref(p)} className="truncate font-medium hover:underline">
                {p.name}
              </Link>
              {p.following && (
                <HeartIcon
                  role="img"
                  aria-label="Following"
                  className="size-3.5 shrink-0 fill-current text-accent"
                />
              )}
            </span>
            {!!p.artists?.length && (
              <span className="truncate text-sm text-text-secondary">
                {/* Linked on wider screens; on phones the row's own link is the tap target. */}
                <span className="max-sm:hidden">
                  <ArtistList artists={p.artists} linked />
                </span>
                <span className="sm:hidden">
                  <ArtistList artists={p.artists} />
                </span>
              </span>
            )}
            {(p.creator || p.summary) && (
              <span className="truncate text-sm text-text-muted">
                {/* The author column is hidden on phones: name them here instead. */}
                {p.creator && (
                  <span className="sm:hidden">
                    By {p.creator}
                    {p.summary && ' · '}
                  </span>
                )}
                {p.summary}
              </span>
            )}
          </span>
        </span>
      );
    },
  },
  {
    id: 'author',
    label: 'Author',
    width: 'w-36',
    hideBelow: 'sm',
    cell: (p) => <span className="block truncate text-text-secondary">{p.creator ?? '—'}</span>,
  },
  {
    id: 'status',
    label: 'Status',
    width: 'w-32',
    cell: (p) => {
      if (!p.status) return null;
      const { label, icon: Icon } = STATUS[p.status];
      return (
        <span className="inline-flex items-center gap-1.5 text-text-muted">
          <Icon className="size-3.5 shrink-0" aria-hidden />
          {label}
        </span>
      );
    },
  },
  {
    id: 'tracks',
    label: 'Tracks',
    align: 'right',
    width: 'w-20',
    cell: (p) => (p.trackCount === undefined ? '—' : numberFormat.format(p.trackCount)),
  },
  {
    id: 'duration',
    label: 'Length',
    align: 'right',
    width: 'w-28',
    hideBelow: 'lg',
    cell: (p) => (p.duration ? readableDuration(p.duration) : '—'),
  },
  {
    id: 'plays',
    label: 'Plays (30d)',
    sortable: true,
    oneWay: true,
    firstDir: 'desc',
    align: 'right',
    width: 'w-28',
    hideBelow: 'md',
    cell: (p) => count(p.recentPlayCount),
  },
  {
    id: 'followers',
    label: 'Followers',
    sortable: true,
    oneWay: true,
    firstDir: 'desc',
    align: 'right',
    width: 'w-24',
    hideBelow: 'lg',
    cell: (p) => count(p.followerCount),
  },
  {
    id: 'updated',
    label: 'Updated',
    sortable: true,
    oneWay: true,
    firstDir: 'desc',
    align: 'right',
    width: 'w-32',
    hideBelow: 'sm',
    cell: (p) => (p.updatedAt ? updated(p.updatedAt) : '—'),
  },
];

/** The columns each source fills. */
const PUBLISHED_COLUMNS = [
  'play',
  'name',
  'author',
  'tracks',
  'duration',
  'plays',
  'followers',
  'updated',
];
// Their own: the same, with whether it's public in place of who made it (them).
const OWN_COLUMNS = PUBLISHED_COLUMNS.map((id) => (id === 'author' ? 'status' : id));
// Followed: the library gives each one's name, author, plays and followers, nothing more.
const FOLLOWING_COLUMNS = ['play', 'name', 'author', 'plays', 'followers'];

/**
 * Their own or followed ones, sorted by a column, most first as the User
 * Service sorts. Plays and followers count only while it's public: the rest go
 * last, in the library's order.
 */
function sortLibrary(rows: PlaylistListRow[], sort: string): PlaylistListRow[] {
  if (sort === 'updated') return rows;
  const key = (p: PlaylistListRow) =>
    (sort === 'plays' ? p.recentPlayCount : p.followerCount) ?? -1;
  // Stable: ties keep the library's most-recently-updated order.
  return rows.toSorted((a, b) => key(b) - key(a));
}

const META = { all: 'Shared by listeners', mine: 'Your Playlists', following: 'Following' };

type View = {
  rows: PlaylistListRow[];
  /** The sorted column. */
  sort: string;
  columns: string[];
  /** The next page's cursor (published only), or null on the last page. */
  nextCursor: string | null;
  /** Followed playlists no longer available, left out of the rows (following only). */
  unavailable?: number;
};

export default async function PublicPlaylistsIndex({ artistSlug }: { artistSlug?: string }) {
  const [artist, params] = await Promise.all([
    artistSlug ? findArtistBySlug(artistSlug) : undefined,
    publicPlaylistsSearchParams.get(),
  ]);
  if (artistSlug && !artist) deny(404);
  const scope = artistSlug ? 'all' : params.scope;
  const mine = scope === 'mine';
  const signedIn = sessionCookie.get() !== null;

  let view: View;
  const sortId = params.sort?.replace(/^-/, '') ?? '';
  if (scope === 'following') {
    const library = await getPlaylistLibrary().catch(denyIfUnavailable);
    if (!library) redirect(signInHref(followingPlaylistsHref()));
    const rows = followedPlaylistRows(library.followed);
    // Only plays and followers to sort by: the listing's default, most played first.
    const sort = sortId === 'followers' ? sortId : 'plays';
    view = {
      rows: sortLibrary(rows, sort),
      sort,
      columns: FOLLOWING_COLUMNS,
      nextCursor: null,
      unavailable: library.followed.length - rows.length,
    };
  } else if (mine) {
    // The library comes whole, most recently updated first: sorted here, the same ways.
    const library = await getPlaylistLibrary().catch(denyIfUnavailable);
    if (!library) redirect(signInHref(myPlaylistsHref()));
    const sort = Object.hasOwn(API_SORTS, sortId) ? sortId : 'updated';
    view = {
      rows: sortLibrary(await ownPlaylistRows(library.owned), sort),
      sort,
      columns: OWN_COLUMNS,
      nextCursor: null,
    };
  } else {
    const sort = Object.hasOwn(API_SORTS, sortId) ? sortId : spec.defaultSort.id;
    const [page, library] = await Promise.all([
      getPublicPlaylistPage(API_SORTS[sort], artist?.id, params.cursor).catch(denyIfUnavailable),
      // Only to mark the ones they follow: the listing shows without it.
      signedIn ? getPlaylistLibrary().catch(() => null) : null,
    ]);
    // A cursor the User Service refused (from another sort, or made up).
    if (!page) deny(404);
    const followed = new Set(library?.followed.map((p) => p.playlist_id));
    const rows = followed.size
      ? page.rows.map((p) => (followed.has(p.playlistId) ? { ...p, following: true } : p))
      : page.rows;
    view = { rows, sort, columns: PUBLISHED_COLUMNS, nextCursor: page.nextCursor };
  }

  const pathname = artistSlug
    ? href('/artists/[artistSlug]/playlists', { artistSlug })
    : href('/playlists');
  const pageHref = (cursor?: string) =>
    publicPlaylistsSearchParams.href(pathname, { sort: params.sort, cursor });
  const result: TableResult<PlaylistListRow> = {
    rows: view.rows,
    total: view.rows.length,
    totalAll: view.rows.length,
    page: 1,
    pageCount: 1,
    start: 1,
    sort: { id: view.sort, dir: 'desc' },
    facets: {},
  };

  return (
    <div className="detail-page flex flex-col gap-6">
      <PageHeader
        crumbs={[artist ? artistCrumb(artist) : ALL_ARTISTS_CRUMB]}
        cover={artist && <ArtistCover artist={artist} />}
        title="Playlists"
        meta={[artist ? undefined : META[scope]]}
        aside={!artistSlug && signedIn ? <PlaylistScopeTabs scope={scope} /> : undefined}
        actions={
          <>
            {/* An artist's listing links out to every artist's. */}
            {artistSlug && (
              <Link href={href('/playlists')} className="header-action">
                <ListMusicIcon className="size-4" aria-hidden />
                All Playlists
              </Link>
            )}
            {/* Signed out, the new playlist page signs them in first. */}
            <Link href={href('/playlists/new')} className="header-action-primary">
              <PlusIcon className="size-4" aria-hidden />
              New Playlist
            </Link>
          </>
        }
      />
      <div className="flex flex-col gap-4">
        <DataTable
          pathname={pathname}
          // Only the sort (and whose): a header link starts its order from the first page.
          params={scope === 'all' ? { sort: params.sort } : { scope, sort: params.sort }}
          spec={mine ? { ...spec, defaultSort: { id: 'updated', dir: 'desc' } } : spec}
          result={result}
          columns={columns.filter((c) => view.columns.includes(c.id))}
          rowKey={(p) => p.playlistId}
          rowHref={playlistHref}
          minWidth="min-w-0"
          noun="playlist"
          controls={false}
        />
        {!!view.unavailable && (
          <p className="mb-0 text-sm text-text-muted">
            {view.unavailable === 1
              ? '1 playlist you follow is no longer available.'
              : `${numberFormat.format(view.unavailable)} playlists you follow are no longer available.`}
          </p>
        )}
        {(params.cursor || view.nextCursor) && (
          <nav aria-label="Pages" className="flex items-center justify-between gap-3">
            {params.cursor ? (
              <Link href={pageHref()} className="header-action">
                First Page
              </Link>
            ) : (
              <span />
            )}
            {view.nextCursor && (
              <Link href={pageHref(view.nextCursor)} className="header-action">
                More Playlists
              </Link>
            )}
          </nav>
        )}
      </div>
    </div>
  );
}

export async function publicPlaylistsIndexMetadata({ artistSlug }: { artistSlug?: string }) {
  if (!artistSlug) return { title: 'Playlists' };
  const artist = await findArtistBySlug(artistSlug);
  return artist ? { title: `Playlists | ${artist.name}` } : {};
}
