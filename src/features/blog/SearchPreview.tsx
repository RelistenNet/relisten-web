import SearchPanel, { type SavedSearch } from '@/ui/search/SearchPanel';

/**
 * The site's search box in a post, open on a search saved with the post (posts are
 * rendered at build time). It works: type over it to search. Its height is fixed, so
 * new results never move the text below. On wide screens it runs a little past the
 * text, as MobileScreens does.
 */
export default function SearchPreview({ search }: { search: SavedSearch }) {
  return (
    <figure aria-label={`Search: ${search.query}`} className="my-10 lg:-mx-8">
      <div className="rounded-xl border border-hairline">
        <SearchPanel saved={search} maxHits={3} listClassName="h-51 max-h-none" />
      </div>
      <figcaption className="mt-3 text-center text-sm text-foreground/70">Try it here</figcaption>
    </figure>
  );
}
