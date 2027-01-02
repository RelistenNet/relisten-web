'use client';

import { HeartIcon } from 'lucide-react';
import { Suspense, useContext } from 'react';
import type { FavoriteTarget } from '@/domain/favorites';
import cn from '@/lib/cn';
import { MenuItem } from '@/ui/base/Menu';
import { FavoritesContext } from './FavoritesProvider';
import { useFavoritesStore, useIsFavorite } from './hooks';

// A heart: favorites something, or takes it out of the listener's favorites (docs/favorites.md).
// Only for signed-in listeners: signed out, it renders nothing. Until the
// library is in, it's a disabled heart in the same place, so nothing moves.

type FavoriteProps = {
  /** What a click adds. */
  target: FavoriteTarget;
  /**
   * More that counts as this being a favorite, and is taken out with it: a
   * show page's heart saves the tape on screen, and counts (and clears) the
   * show, its other tapes and their tracks, as the apps do.
   */
  also?: FavoriteTarget[];
  /** For screen readers: "Add <name> to Favorites". */
  name: string;
};

type Variant = {
  /** `icon`: a bare heart, for rows. `action`: a labelled header action. */
  variant?: 'icon' | 'action';
  className?: string;
};

const label = (on: boolean, name: string) =>
  on ? `Remove ${name} from Favorites` : `Add ${name} to Favorites`;

function Heart({
  on,
  name,
  variant = 'icon',
  className,
  disabled,
  onClick,
}: Variant & { on: boolean; name: string; disabled?: boolean; onClick?: () => void }) {
  const icon = <HeartIcon className={cn('size-4 shrink-0', on && 'fill-current')} aria-hidden />;
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={on}
      aria-label={label(on, name)}
      title={variant === 'icon' ? label(on, name) : undefined}
      className={cn(
        variant === 'action'
          ? cn(on ? 'header-action-active' : 'header-action')
          : `
            inline-flex size-8 shrink-0 items-center justify-center rounded-md
            hover:bg-surface-hover
            focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent
          `,
        variant === 'icon' && (on ? 'text-accent' : 'text-text-muted hover:text-text-primary'),
        'disabled:opacity-50',
        className
      )}
    >
      {icon}
      {variant === 'action' && (on ? 'Favorited' : 'Favorite')}
    </button>
  );
}

function LiveHeart({ target, also, name, ...variant }: FavoriteProps & Variant) {
  const store = useFavoritesStore();
  const targets = also ? [target, ...also] : [target];
  const on = useIsFavorite(store, targets);
  if (!store) return null;
  return (
    <Heart
      {...variant}
      on={on}
      name={name}
      onClick={() => (on ? store.setFavorite(targets, false) : store.setFavorite([target], true))}
    />
  );
}

export default function FavoriteButton(props: FavoriteProps & Variant) {
  if (!useContext(FavoritesContext)) return null;
  return (
    <Suspense fallback={<Heart {...props} on={false} disabled />}>
      <LiveHeart {...props} />
    </Suspense>
  );
}

function LiveMenuItem({ target, also, name }: FavoriteProps) {
  const store = useFavoritesStore();
  const targets = also ? [target, ...also] : [target];
  const on = useIsFavorite(store, targets);
  if (!store) return null;
  return (
    <MenuItem
      icon={HeartIcon}
      aria-label={label(on, name)}
      onClick={() => (on ? store.setFavorite(targets, false) : store.setFavorite([target], true))}
    >
      {on ? 'Remove from Favorites' : 'Add to Favorites'}
    </MenuItem>
  );
}

/** The same, as a ⋯ menu's item. */
export function FavoriteMenuItem(props: FavoriteProps) {
  if (!useContext(FavoritesContext)) return null;
  return (
    <Suspense fallback={null}>
      <LiveMenuItem {...props} />
    </Suspense>
  );
}

/** A tape card's heart (TapesColumn's `tapeActions`). */
export function TapeFavoriteButton({ sourceId }: { sourceId: string }) {
  return <FavoriteButton target={{ kind: 'source', id: sourceId }} name="this tape" />;
}
