import { ListMusicIcon } from 'lucide-react';
import cn from '@/lib/cn';
import ArtistCover from '@/ui/base/ArtistCover';

const SIZES = {
  // A page header's, as ArtistCover's.
  md: { box: 'size-14 rounded-lg sm:size-16', icon: 'size-6 sm:size-7' },
  // A list row's thumbnail.
  sm: { box: 'size-10 rounded-md', icon: 'size-4' },
};

/**
 * A playlist's cover: its main artist's, or a plain one while it names none (and
 * on the playlists pages about no one artist). Every playlists page's header has
 * one, so its title starts at the same place from the listing to a playlist.
 */
export default function PlaylistCover({
  artist,
  size = 'md',
}: {
  artist?: { id: string; name: string };
  size?: keyof typeof SIZES;
}) {
  if (artist) return <ArtistCover artist={artist} size={size} />;
  return (
    <div
      aria-hidden
      className={cn(
        'flex shrink-0 items-center justify-center bg-surface-hover text-text-muted',
        SIZES[size].box
      )}
    >
      <ListMusicIcon className={SIZES[size].icon} />
    </div>
  );
}
