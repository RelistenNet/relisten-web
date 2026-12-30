import { Link } from '@timber-js/app/client';
import { AccountMenu, SiteMenu } from './NavMenus';
import Player from '@/player/PlayerBar';
import { Toaster } from 'sonner';
import { Popover, PopoverContent, PopoverTrigger } from '@/ui/base/shadcn/popover';
import MainNavHeader from './MainNavHeader';
import GlobalSearch from './GlobalSearch';
import { CircleUserRoundIcon, SettingsIcon } from 'lucide-react';
import SettingsPanel from './SettingsPanel';
import ArtistTabs from './ArtistTabs';
import { accountSection } from './siteSections';
import { latestNewPost } from '@/lib/blog/getPosts';
import { NewPostNudge } from '@/features/blog/NewPostNudge';
import { sessionCookie } from '@/lib/session/sessionCookie';
import { TOASTER_ID } from '@/player/toasts';

// The same on every page: what depends on the page (the artist, the site
// page's title, active tabs) the client components read from the URL and the
// browsing artist (browsingArtistContext). So a 'document' layout renders it
// once, re-rendered only when the user agent or the session cookie changes.
export default function NavBar() {
  const newPost = latestNewPost();
  const signedIn = sessionCookie.get() !== null;
  const account = accountSection(signedIn);

  return (
    <>
      {/* The player's toasts (playback failures, play prompts), wherever the player is. */}
      <Toaster
        id={TOASTER_ID}
        position="bottom-center"
        // Bottom: clear of the home indicator on phones (sonner's default offsets, plus
        // the inset). Top, for the play prompt: just under the header and its player
        // (the nav row, plus the player's own row below lg).
        offset={{ bottom: 'calc(env(safe-area-inset-bottom, 0px) + 24px)', top: '58px' }}
        mobileOffset={{
          bottom: 'calc(env(safe-area-inset-bottom, 0px) + 16px)',
          top: 'calc(env(safe-area-inset-top, 0px) + 108px)',
        }}
        richColors
        closeButton
      />
      <div
        className="
          navigation relative grid grid-cols-[auto_1fr_auto] grid-rows-[50px_50px]
          border-b border-b-hairline bg-surface-raised px-2 text-text-primary
          max-lg:sticky max-lg:top-0 max-lg:z-20
          lg:h-[50px] lg:grid-cols-[1fr_auto_1fr] lg:grid-rows-1 lg:px-4
        "
      >
        <MainNavHeader />
        {/* Below lg, a row of its own under the nav. It's there without a track too, empty,
            so the page doesn't move when the saved one loads. */}
        <div
          className="
            player overflow-hidden text-center
            max-lg:col-span-full max-lg:row-start-2 max-lg:-mx-2
            lg:max-w-[44vw] lg:min-w-[44vw] lg:justify-self-center
            xl:max-w-[38vw] xl:min-w-[38vw]
          "
        >
          <Player />
        </div>

        <div
          className="
            relative flex h-full items-center gap-0.5 justify-self-end text-sm font-medium
            max-xl:gap-2
            max-lg:col-start-3 max-lg:row-start-1
          "
        >
          {/* Only at 2xl: narrower, the player reaches it. The Site menu's Blog row says "New" at every width. */}
          <NewPostNudge post={newPost} className="right-full mr-3 max-2xl:hidden" />
          <GlobalSearch />

          <SiteMenu
            signedIn={signedIn}
            blogHasNew={newPost !== null}
            className="nav-btn cursor-pointer gap-1 max-xl:order-last"
          />

          <span aria-hidden="true" className="mx-1.5 h-4 w-px bg-hairline max-xl:hidden" />
          {signedIn ? (
            <AccountMenu className="nav-btn cursor-pointer gap-1.5 whitespace-nowrap max-xl:hidden" />
          ) : (
            <Link
              className="nav-btn gap-1.5 whitespace-nowrap max-xl:hidden"
              href={account.href}
              prefetch={false}
            >
              <CircleUserRoundIcon className="size-4" aria-hidden="true" />
              {account.label}
            </Link>
          )}
          {/* At every width: the Site menu holds links only. Below xl, the menu comes after it. */}
          <Popover align="end" sideOffset={4}>
            <PopoverTrigger aria-label="Settings" className="nav-btn cursor-pointer">
              <SettingsIcon className="size-4" aria-hidden="true" />
            </PopoverTrigger>
            <PopoverContent
              // On phones, from the screen's edge: the menu button sits right of this one.
              className="w-[min(24rem,calc(100vw-1rem))] gap-0 p-3 max-sm:right-2! max-sm:left-auto!"
              arrowClassName="hidden"
            >
              <SettingsPanel />
            </PopoverContent>
          </Popover>
        </div>
      </div>
      <ArtistTabs />
    </>
  );
}
