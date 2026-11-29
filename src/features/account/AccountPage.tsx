import { Link } from '@timber-js/app/client';
import { href } from '@timber-js/app/routes';
import { ChevronRightIcon, InfoIcon } from 'lucide-react';
import { getPlaylistLibrary, type PlaylistLibrary } from '@/data/playlists';
import { denyIfSessionUnavailable, getCurrentUser } from '@/data/session';
import { accountSearchParams } from '@/lib/searchParams/sessionSearchParams';
import {
  followingPlaylistsHref,
  myPlaylistsHref,
} from '@/lib/searchParams/publicPlaylistsSearchParams';
import { numberFormat } from '@/lib/utils';
import SessionForms from './SessionForms';
import SignInButtons from './SignInButtons';

/** Null on an outage: the counts say so, and the rest of the page still renders. */
const loadLibrary = (): Promise<PlaylistLibrary | null> =>
  getPlaylistLibrary().catch((err) => {
    console.error('[account] playlist library failed', err);
    return null;
  });

/**
 * Signed out: Relisten's sign-in page. Apple and Google buttons come back to
 * `return_to` (a page that sent the visitor here) or here. Signed in: the
 * username, Switch Account / Sign Out, and counts of the listener's playlists.
 */
export default async function AccountPage() {
  // Both read the session cookie: fetched together, not one after the other.
  const [user, library] = await Promise.all([
    getCurrentUser().catch(denyIfSessionUnavailable),
    loadLibrary(),
  ]);

  if (!user) return <SignIn />;

  return (
    <div className="flex flex-col gap-10">
      <section
        aria-labelledby="account-name"
        className="flex flex-wrap items-center justify-between gap-5"
      >
        <div className="flex min-w-0 items-center gap-4">
          <span
            aria-hidden="true"
            className="
              flex size-16 flex-none items-center justify-center rounded-full bg-relisten-700
              text-3xl font-bold text-white
            "
          >
            {user.username.charAt(0).toUpperCase()}
          </span>
          <div className="flex min-w-0 flex-col gap-1">
            <p className="mb-0 text-xs font-medium tracking-wider text-text-muted uppercase">
              Account
            </p>
            <h1 id="account-name" className="mb-0 truncate text-[28px] font-bold">
              {user.username}
            </h1>
          </div>
        </div>
        <SessionForms />
      </section>

      <PlaylistCounts library={library} />
    </div>
  );
}

function SignIn() {
  const { return_to: returnTo, select_account: selectAccount = false } = accountSearchParams.get();
  // After Switch Account, return_to is /account itself: no Back link.
  const fromPage = returnTo && !selectAccount ? returnTo : undefined;

  return (
    <section
      aria-labelledby="sign-in-title"
      className="
        mx-auto flex max-w-sm flex-col gap-6 rounded-2xl border border-hairline bg-surface-raised
        px-8 pt-10 pb-8
        max-sm:border-0 max-sm:bg-transparent max-sm:px-0 max-sm:pt-4
      "
    >
      <div className="flex flex-col gap-2">
        {fromPage && (
          <Link
            href={fromPage}
            className="mb-2 self-start text-sm text-text-secondary hover:text-text-primary"
          >
            ‹ Back
          </Link>
        )}
        <h1 id="sign-in-title" className="mb-0 text-[28px] font-bold">
          {selectAccount
            ? 'Sign In Again'
            : fromPage
              ? 'Sign In to Continue'
              : 'Sign In to Relisten'}
        </h1>
        <p className="mb-0 text-[15px] leading-normal text-text-secondary">
          {selectAccount
            ? 'You’re signed out. Choose how to sign in to the other account.'
            : fromPage
              ? 'That page needs a Relisten account. You’ll go straight back to it once you’re signed in.'
              : 'Sync your favorites between web and mobile and create playlists'}
        </p>
      </div>

      <SignInButtons returnTo={returnTo ?? href('/account')} selectAccount={selectAccount} />

      <div
        className="
          flex gap-2.5 rounded-[10px] bg-surface-elevated px-3.5 py-3 text-sm leading-normal
          text-text-secondary
        "
      >
        <InfoIcon aria-hidden="true" className="mt-0.5 size-4 flex-none text-text-muted" />
        <p className="mb-0">
          Already use Relisten on your phone? Use the same account provider for proper syncing.
        </p>
      </div>
    </section>
  );
}

const playlists = (n: number) => `${numberFormat.format(n)} ${n === 1 ? 'playlist' : 'playlists'}`;

const ROW = 'flex items-center justify-between gap-3 px-4 py-3.5';

/**
 * How many playlists the listener has made and follows, each leading to its own
 * listing. Archived ones aren't counted.
 */
function PlaylistCounts({ library }: { library: PlaylistLibrary | null }) {
  if (!library) {
    return (
      <p className="text-text-muted">Your playlists couldn&rsquo;t be loaded. Try again later.</p>
    );
  }

  const owned = library.owned.filter((p) => !p.archived).length;

  return (
    <nav
      aria-label="Your playlists"
      className="
        flex flex-col divide-y divide-hairline overflow-hidden rounded-xl border border-hairline
        bg-surface-raised
      "
    >
      <CountRow href={myPlaylistsHref()} label="Your Playlists" count={owned} />
      <CountRow href={followingPlaylistsHref()} label="Following" count={library.followed.length} />
    </nav>
  );
}

function CountRow({ href, label, count }: { href: string; label: string; count: number }) {
  return (
    <Link href={href} className={`${ROW} group hover:bg-surface-hover`}>
      <span className="font-medium">{label}</span>
      <span className="flex items-center gap-1 text-sm text-text-muted">
        {playlists(count)}
        <ChevronRightIcon aria-hidden="true" className="size-4 group-hover:text-text-primary" />
      </span>
    </Link>
  );
}
