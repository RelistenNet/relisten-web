# Collections

A collection is a curated set of shows from several performers. It might be a taper's archive (Aadam Jacobs: 3,828 shows by 1,945 artists) or a band family (Jerry Garcia: 1,272 shows by 10 artists). The API decides which shows are in a collection. Web never stores that list; it renders what the API returns.

The relisten-mobile app shipped collections first (commits e1f91eba, aba50daa, e63caa2e, 1cc965eb). This is web's version.

## URLs

| Path                                   | Shows                                      |
| -------------------------------------- | ------------------------------------------ |
| `/collections/[collectionSlug]`        | the collection's years                     |
| `/collections/[collectionSlug]/[year]` | that year's shows, each with its performer |

- **A `/collections` prefix, not the artists' slug space.** The browse view puts `[artistSlug]` at the top level, so a collection slug there could clash with an artist's. Under the prefix, the static `collections` segment takes precedence over `[artistSlug]`.
- **Looked up by slug.** URLs carry the slug. `GET /collections/by-slug/{slug}` (RelistenApi #184) returns the collection with its id. The artists, years and shows endpoints take that id.
- **Real 404s.** An unknown slug, a year the collection has no shows in, or a year that isn't four digits is a 404 before the shell flushes (review lesson 13).
- **A collection year's shows open in their performer's browse view** (`/[artistSlug]/[year]/[month]/[day]`), leaving the collection.

## Data

`src/data/collections.ts` holds one resource per API call: `collections`, `collectionBySlug`, `collectionYears`, `collectionArtists` and `collectionYearShows`. `collectionYearShows` takes a performer's artist id, or `''` for all performers.

Shows carry only their performer's `artistId`. Pages join it to the artist directory (`getArtistDirectory`) for the artist's name and slug. The directory leaves out search-only artists (Garcia/Grisman), so their names come from the collection's own artists list. Their pages 404 for now (RE-117), so their rows aren't linked.

## The browse view

The collection routes live in the `(browse)` group, so they render as columns like an artist's. The collection's layout renders the years column, the year's layout renders the shows column, and each page pads the remaining columns.

Still to come (RE-112):

- collections in the Artists column;
- performer chips on a year's shows;
- an All Performers list;
- phone navigation. On phones, `MobileBrowseNav` counts URL segments to pick the visible column, and `/collections/x` is two segments, the same as an artist's year, so it shows the wrong column.

Search results that open collections are RE-113.
