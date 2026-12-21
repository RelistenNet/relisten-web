import { collections } from '@/data/collections';
import ArtistsColumn from '@/features/browse/ArtistsColumn';
import BrowseColumn from '@/features/browse/BrowseColumn';
import BrowseContainer from '@/features/browse/BrowseContainer';
import { ReactNode } from 'react';
import MobileBrowseNav from '@/features/browse/MobileBrowseNav';

// Under the nav ((main)/layout.tsx). Rendered once per document
// (layoutDefaults), with the artists column, which depends on no request
// input. Each deeper browse layout renders its own column, keyed by default on
// the params on its path.
export default async function BrowseLayout({ children }: { children: ReactNode }) {
  // Listed after the featured artists. Without them (the API down), the column
  // lists artists alone.
  const collectionRows = (await collections.get().catch(() => [])).map(
    ({ slug, name, showCount, artistCount }) => ({ slug, name, showCount, artistCount })
  );
  return (
    <>
      <MobileBrowseNav />
      <BrowseContainer>
        <BrowseColumn>
          <ArtistsColumn collections={collectionRows} />
        </BrowseColumn>
        {children}
      </BrowseContainer>
    </>
  );
}
