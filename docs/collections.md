# Collections

A collection is a curated set of shows from several performers. It might be a taper's archive (Aadam Jacobs: 3,828 shows by 1,945 artists) or a band family (Jerry Garcia: 1,272 shows by 10 artists). The API decides which shows are in a collection. Web never stores that list; it renders what the API returns.

The relisten-mobile app shipped collections first (commits e1f91eba, aba50daa, e63caa2e, 1cc965eb). This is web's version.

## URLs

| Path             | Shows                                      |
| ---------------- | ------------------------------------------ |
| `/[slug]`        | the collection's years                     |
| `/[slug]/[year]` | that year's shows, each with its performer |

- **The browse view shares the artists' slug space.** `/aadam-jacobs` browses a collection as `/grateful-dead` browses an artist. The first segment is still `[artistSlug]`. `loadBrowseSubject` (`src/features/browse/load.ts`) resolves it to an artist first, then a collection, else nothing (404). An artist wins a slug both have. None collide today.
- **Resolved from cached lists.** The artist directory and the `collections` list (30 minutes) settle which a slug is, so an unknown slug (a bot's) costs no API call. The browse middleware lets a collection's slug through; its legacy `?source=` handling is for artists. The year and shows columns then read the collection by slug (`GET /collections/by-slug/{slug}`, RelistenApi #184) and its years and shows by id.
- **`/collections/[slug]` is reserved** for a collection's explore page (its description, links, performers), which isn't built yet.
- **Real 404s.** An unknown slug, a year the collection has no shows in, a malformed year, or a show URL under a collection (`/aadam-jacobs/2017/03/04`) is a 404 before the shell flushes (review lesson 13).
- **A collection year's shows open in their performer's browse view** (`/[artistSlug]/[year]/[month]/[day]`), leaving the collection.

## Data

`src/data/collections.ts` holds one resource per API call: `collections`, `collectionBySlug`, `collectionYears`, `collectionArtists` and `collectionYearShows`. `collectionYearShows` takes a performer's artist id, or `''` for all performers.

Shows carry only their performer's `artistId`. Pages join it to the artist directory (`getArtistDirectory`) for the artist's name and slug. The directory leaves out search-only artists (Garcia/Grisman), so their names come from the collection's own artists list. Their pages 404 for now (RE-117), so their rows aren't linked.

## The browse view

The `[artistSlug]` layouts branch on `loadBrowseSubject`: for a collection, the years column is `CollectionYearsColumn` and the shows column `CollectionShowsColumn`. The Artists column lists the collections after the featured artists.

Still to come (RE-112):

- performer chips on a year's shows;
- an All Performers list;

Search results that open collections are RE-113.
