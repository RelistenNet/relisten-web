# Collections

A collection is a curated set of shows from several performers. It might be a taper's archive (Aadam Jacobs: 3,828 shows by 1,945 artists) or a band family (Jerry Garcia: 1,272 shows by 10 artists). The API decides which shows are in a collection. Web never stores that list; it renders what the API returns.

The relisten-mobile app shipped collections first (commits e1f91eba, aba50daa, e63caa2e, 1cc965eb). This is web's version.

## URLs

| Path                           | Shows                                       |
| ------------------------------ | ------------------------------------------- |
| `/[slug]`                      | the collection's years                      |
| `/[slug]/[year]`               | that year's shows, each with its performer  |
| `/[slug]/[year]/[month]/[day]` | a show: its songs and tapes, as an artist's |

- **The browse view shares the artists' slug space.** `/aadam-jacobs` browses a collection as `/grateful-dead` browses an artist. The first segment is still `[artistSlug]`. `loadBrowseSubject` (`src/features/browse/load.ts`) resolves it to an artist first, then a collection, else nothing (404). An artist wins a slug both have. None collide today.
- **Resolved from cached lists.** The artist directory and the `collections` list (30 minutes) settle which a slug is. A slug the directory lacks is looked up once through the API (`findArtistBySlug`: search-only artists) and cached for 30 minutes, unknown ones (a bot's) included. The browse middleware lets a collection's slug through; its legacy `?source=` handling is for artists. The year and shows columns then read the collection by slug (`GET /collections/by-slug/{slug}`, RelistenApi #184) and its years and shows by id.
- **`/collections` lists every collection**, and `/collections/[slug]` is a collection's own page (below).
- **A show stays in the collection.** A date can hold several shows (three bands at Beat Kitchen on 1/21/2017), so on such a date links add `?show=` with the show's id without its `show_` prefix, as `?source=` drops `source_` (`collectionShowSearchParams`, which also carries `?source=`). With no `?show=`, the date's first show opens. The show layout is keyed on `?show=`, so picking another re-renders it. `?source=` stays client-side.
- **It plays as the performer's.** The songs and tapes columns get the performer's slug and name, so the queue, the player and scrobbles name them. The performer comes from the artist directory, or from `artistById` for a search-only one. The URL doesn't name the performer, so playback can't follow it to a track page: a click plays and stays (`PlayingTrackList`'s `inCollection`), and a track's link is the show on its tape.
- **Real 404s.** An unknown slug, a year the collection has no shows in, a malformed year, a date with no show, or a `?show=` that isn't one of the date's shows is a 404 before the shell flushes (review lesson 13). A malformed `?show=` is no choice.

## Data

`src/data/collections.ts` holds one resource per API call: `collections`, `collectionBySlug`, `collectionYears`, `collectionArtists` (with each performer's slug, RelistenApi #185), `collectionShows` (every show across years, #185; 3,828 for Aadam Jacobs in one request, cached slim for 30 minutes) and `collectionYearShows` (one year's, optionally one performer's, for the browse view's shows column).

## The collection's page

`/collections/[slug]` is laid out like a venue's page: a `PageHeader` (links, stats, description), a Shows / Artists switch, then a table. Shows lists every show, narrowed by the year chart and the year, soundboard and artist filters (the artist filter is a chip, set from the Artists table, never a menu of thousands). `/collections/[slug]/artists` lists the performers, busiest first; each opens the Shows table filtered to them.

Shows carry only their performer's `artistId`. The collection's own artists list (`collectionArtists`) gives the name and slug. The artist directory (`getArtistDirectory`) can't: it leaves out search-only artists (Garcia/Grisman, and 1,777 of Aadam Jacobs's 1,945 performers). An open show resolves them with `artistById`, and their own pages open through `findArtistBySlug`.

## The browse view

The `[artistSlug]` layouts branch on `loadBrowseSubject`: for a collection, the years column is `CollectionYearsColumn` and the shows column `CollectionShowsColumn`.

## In the artist lists and search

A collection is listed as if it were an artist, with a "Collection" tag and no section of its own, as on mobile. `collectionListItems` (`src/lib/artistRows.ts`) turns the collections into artist rows, so the Artists column and the nav's picker sort, group and filter them with the artists. The API's `visibility` decides where:

- `featured` (Aadam Jacobs, Jerry Garcia): Featured Artists;
- `listed` (NYCTaper): Primary Artists;
- `search_only`: in neither list, nor on `/collections`; its own pages still open.

The API gives collections no play counts, so they come last in their group when sorting by popularity.

Search returns matching collections apart from its ranked results. All shows them first, or second when the top result is an artist.

Still to come (RE-112):

- performer chips on a year's shows;
- an All Performers list.
