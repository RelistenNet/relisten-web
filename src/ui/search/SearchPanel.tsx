'use client';

import { Suspense, use, useState } from 'react';
import { useRouter } from '@timber-js/app/client';
import { ArrowRightIcon } from 'lucide-react';
import {
  Command,
  CommandInput,
  CommandList,
  CommandEmpty,
  CommandGroup,
  CommandItem,
} from '@/ui/base/shadcn/command';
import { HitText, KindIcon } from './SearchHitParts';
import { MIN_QUERY_LENGTH, type SearchResults } from '@/lib/search';
import { searchPageSearchParams } from '@/lib/searchParams/searchPageSearchParams';
import cn from '@/lib/cn';
import { normalizeQuery as normalize, useSearchRequest } from '@/lib/useSearchRequest';

// The search box, in the nav bar (⌘K) and in a post: typeahead over /api/search, the top matches
// across kinds, and a way through to the full /search page.
//
// The box updates on every keystroke. Once typing pauses, a transition starts
// that query's request and puts its promise in state (useSearchRequest); the
// results read it with `use`.
// While it loads, the transition keeps the previous results on screen; they
// stay faded from the keystroke until the new ones render. A backspace to an earlier query refetches, which
// the browser answers from its HTTP cache (/api/search is cacheable).

/** A search already made: its query (normalized) and what it found. */
export type SavedSearch = { query: string; results: SearchResults };

export default function SearchPanel({
  onNavigate,
  saved,
  autoFocus = false,
  maxHits = 8,
  listClassName = 'max-h-[min(24rem,60dvh)]',
}: {
  /** Called as a result is opened. */
  onNavigate?: () => void;
  /** Open on this search. It's shown as saved; only typing something else asks the server. */
  saved?: SavedSearch;
  autoFocus?: boolean;
  /** The most results listed, before All results. */
  maxHits?: number;
  listClassName?: string;
}) {
  const [query, setQuery] = useState(saved?.query ?? '');
  const search = useSearchRequest(normalize(query) === saved?.query ? '' : query);
  // The saved results stay up, faded, until the first typed query's arrive.
  const request = search.request ?? saved ?? null;
  const { isPending } = search;
  // The highlighted row belongs to the results it was chosen in. New results
  // start with none, and cmdk highlights their first row.
  const [selection, setSelection] = useState({ query: '', value: '' });
  const router = useRouter();

  const typed = query.trim();

  const navigate = (to: string) => {
    onNavigate?.();
    router.push(to);
  };

  const allResults = searchPageSearchParams.href('/search', { q: typed });
  const selected = request && selection.query === request.query ? selection.value : '';

  return (
    <Command
      label="Search Relisten"
      shouldFilter={false}
      loop
      value={selected}
      onValueChange={(value) => request && setSelection({ query: request.query, value })}
      onKeyDown={(e) => {
        // Enter before any results: the full results page.
        if (e.key === 'Enter' && !selected && typed.length >= MIN_QUERY_LENGTH)
          navigate(allResults);
      }}
    >
      <CommandInput
        placeholder="Artists, songs, venues, dates…"
        value={query}
        onValueChange={setQuery}
        autoFocus={autoFocus}
      />
      <CommandList className={listClassName}>
        {typed.length < MIN_QUERY_LENGTH ? (
          <CommandEmpty className="text-text-muted">Search all of Relisten.</CommandEmpty>
        ) : !request ? (
          <Message>Searching…</Message>
        ) : (
          <Suspense fallback={<Message>Searching…</Message>}>
            {/* Not the box's results: faded while typing pauses and while the new request loads. */}
            <div
              className={cn(
                'transition-opacity duration-150',
                (isPending || request.query !== normalize(query)) && 'opacity-50'
              )}
            >
              {/* A new result set is new rows, so cmdk highlights its first. */}
              <Results
                key={request.query}
                results={request.results}
                maxHits={maxHits}
                onSelect={navigate}
              />
              <AllResultsItem query={typed} href={allResults} onSelect={navigate} />
            </div>
          </Suspense>
        )}
      </CommandList>
    </Command>
  );
}

function Results({
  results: request,
  maxHits,
  onSelect,
}: {
  results: Promise<SearchResults> | SearchResults;
  maxHits: number;
  onSelect: (href: string) => void;
}) {
  const results = request instanceof Promise ? use(request) : request;
  const hits = results.top.slice(0, maxHits);

  if (results.availability === 'unavailable') {
    return <Message>Search isn’t available right now.</Message>;
  }
  if (!hits.length) return <Message>No matches.</Message>;
  return (
    <CommandGroup heading={results.chips.length ? results.chips.join(' · ') : undefined}>
      {hits.map((hit) => (
        <CommandItem
          key={hit.id}
          value={hit.id}
          onSelect={() => onSelect(hit.href)}
          className="min-h-11"
        >
          <KindIcon kind={hit.kind} />
          <HitText hit={hit} compact />
        </CommandItem>
      ))}
    </CommandGroup>
  );
}

function AllResultsItem({
  query,
  href,
  onSelect,
}: {
  query: string;
  href: string;
  onSelect: (href: string) => void;
}) {
  return (
    <CommandGroup>
      <CommandItem
        value="__all-results"
        onSelect={() => onSelect(href)}
        className="min-h-11 text-text-secondary"
      >
        <ArrowRightIcon aria-hidden className="size-4 text-text-muted" />
        <span className="truncate">All results for “{query}”</span>
      </CommandItem>
    </CommandGroup>
  );
}

function Message({ children }: { children: React.ReactNode }) {
  return <p className="mb-0 py-6 text-center text-sm text-text-muted">{children}</p>;
}
