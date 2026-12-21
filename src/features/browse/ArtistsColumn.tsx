'use client';

import { href } from '@timber-js/app/routes';
import { useSegmentParams } from '@timber-js/app/client';
import type { ArtistListItem } from '@/lib/artistRows';
import type { CollectionRow } from './ArtistsColumnWithControls';
import { DEFAULT_ARTIST_SLUG } from '@/lib/defaultArtist';
import ArtistsSelectionTab from './ArtistsSelectionTab';

// The browse view's artists column: each row opens the artist's browse view.
// The primary artists come from the layout's <PrimaryArtists>; the much longer
// archive list is fetched by the client from /api/artists/archive, so it isn't
// serialized into every page's RSC payload.

const browseHref = (artist: ArtistListItem) => href('/[artistSlug]', { artistSlug: artist.slug });

const ArtistsColumn = ({ collections }: { collections: CollectionRow[] }) => {
  const { artistSlug } = useSegmentParams('/(main)/(shell)/(browse)/[artistSlug]');
  // The browse route without an artist (/) browses the default one. The slug
  // can name a collection instead, which marks its row (and no artist's).
  return (
    <ArtistsSelectionTab
      currentSlug={artistSlug ?? DEFAULT_ARTIST_SLUG}
      hrefFor={browseHref}
      collections={collections}
      currentCollection={artistSlug}
    />
  );
};

export default ArtistsColumn;
