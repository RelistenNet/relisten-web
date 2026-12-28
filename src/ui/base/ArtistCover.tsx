import { getArtistGradient } from '@/lib/artistColors';
import cn from '@/lib/cn';

// An artist's cover: their gradient (stable per artist id, the same one the
// album art uses) with their initials. Decorative: the title names the artist.

const initials = (name: string) =>
  name
    .replace(/^the\s+/i, '')
    .split(/\s+/)
    .map((word) => word.match(/[\p{L}\p{N}]/u)?.[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase();

const SIZES = {
  // A page header's.
  md: 'size-14 rounded-lg text-xl sm:size-16 sm:text-2xl',
  // A list row's thumbnail.
  sm: 'size-10 rounded-md text-sm',
};

export default function ArtistCover({
  artist,
  size = 'md',
}: {
  artist: { id: string; name: string };
  size?: keyof typeof SIZES;
}) {
  return (
    <div
      aria-hidden
      className={cn(
        `flex shrink-0 items-center justify-center font-semibold text-black/60 outline-1
        -outline-offset-1 outline-white/10 select-none`,
        SIZES[size]
      )}
      style={{ backgroundImage: getArtistGradient(artist.id) }}
    >
      {initials(artist.name)}
    </div>
  );
}
