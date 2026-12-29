import FavoritesPage from '@/features/favorites/FavoritesPage';

/** The signed-in listener's favorites; signed out, it sends them to sign in. */
export default function Page() {
  return <FavoritesPage />;
}

export const metadata = { title: 'Favorites' };
