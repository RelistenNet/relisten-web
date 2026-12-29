import { ReactNode } from 'react';
import type { LayoutOptions } from '@timber-js/app/server';
import Flex from '@/ui/base/Flex';
import NavBar from '@/shell/NavBar';
import { sessionCookie } from '@/lib/session/sessionCookie';
import { getFavoriteSnapshot } from '@/data/library';
import FavoritesProvider from '@/favorites/FavoritesProvider';

// Every page with the nav: the browse view, the content pages and the embed
// test pages. Rendered once per document (layoutDefaults), so the nav renders
// once, and navigating between the groups below renders only their layouts.
// The nav reads its artist and title on the client (see browsingArtistContext),
// and renders again on sign-in or sign-out for its account link, and for the
// listener's favorites: their snapshot is started here, not awaited, so the page
// never waits on the User Service (hearts wait on it on their own). An outage
// hides the hearts rather than failing the page.
export const layoutOptions = { key: { cookies: [sessionCookie] } } satisfies LayoutOptions;

export default function MainLayout({ children }: { children: ReactNode }) {
  const favorites = sessionCookie.get()
    ? getFavoriteSnapshot().catch((err: unknown) => {
        console.error('[library] /v1/library/snapshot failed', err);
        return null;
      })
    : null;
  return (
    <FavoritesProvider snapshot={favorites}>
      <Flex column className="lg:h-dvh">
        <NavBar />
        {children}
      </Flex>
    </FavoritesProvider>
  );
}
