import { loadArtist, loadYears } from './load';
import YearsColumnWithControls from './YearsColumnWithControls';
import RowHeader from '@/ui/base/RowHeader';

const YearsColumn = async ({
  artistSlug,
  activeYear,
}: {
  artistSlug: string;
  /** The year to mark when the URL names none (a browse root's random show). */
  activeYear?: string;
}) => {
  const artist = await loadArtist(artistSlug);
  const artistYears = await (artist ? loadYears(artist.id) : []);

  return (
    <YearsColumnWithControls
      artistSlug={artistSlug}
      artistName={artist?.name}
      artistYears={artistYears || []}
      activeYear={activeYear}
    >
      <RowHeader key="years-header">Years</RowHeader>
    </YearsColumnWithControls>
  );
};

export default YearsColumn;
