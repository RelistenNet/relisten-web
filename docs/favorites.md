# Favorites: design

Status: built, 2026-12-29 (branch `feat/favorites`). Favorites on relisten-web use the same User Service library API as relisten-mobile, so a heart added on one shows on the other. Mobile's client is the reference for behavior: `relisten-mobile/relisten/library/` (`favorite_sync_service.ts`, `favorite_remote_library_applier.ts`, `favorite_hooks.ts`). The API is in RelistenApi: `RelistenUserService/Controllers/LibraryController.cs` and `Relisten.Accounts.Contracts/Library/`.

## Decisions

- **The API is the apps'.** `GET /v1/library/snapshot` (favorites, with the playlists the rest of the site reads), `GET /v1/library/changes?after=<cursor>` (a 410 `sync_cursor_expired` means take a new snapshot), and `POST /v1/library/favorite-mutations:batch`. The web calls them under the browser namespace, `/api/user/v1/library/…` (`BrowserRouteBoundary` lets `/v1/library` through), same-origin with the session cookie. Writes carry a CSRF token fetched for each write, as playlist writes do (`src/lib/session/userServiceClient.ts`, shared with `src/playlists/transport.ts`). Web sessions carry the `FavoriteMutation` capability (`IdentitySession.AllWeb`).
- **Targets need no conversion.** The catalog's v4 IDs are the targets' IDs (`artist_…`, `show_…`, `source_…`, `track_…`, `song_…`, `imported_song_…`, `venue_…`, `imported_venue_…`, `tour_…`). `favoriteTargetFor(id)` reads a target's kind from its prefix.
- **Only signed-in listeners see hearts.** Signed out, every heart renders nothing, and `/favorites` sends them to sign in. There are no favorites stored in the browser, and nothing to import on sign-in.
- **The shell seeds one store.** `(main)/(shell)/layout.tsx` (keyed on the session cookie) starts the snapshot read without awaiting it and hands the promise to `FavoritesProvider`. The page never waits on the User Service. Each heart suspends on its own, showing a disabled heart in the same place until the library is in, so nothing moves. An outage hides the hearts; it never fails the page. A new session (sign-in, sign-out, switch account) renders the layout again, and a new snapshot starts a new store, so one account never sees another's favorites. The store is per provider, never per module: the server renders for many listeners at once.
- **What a heart shows is the newest change, else the server's.** The store (`src/favorites/store.ts`) holds what the server has acknowledged (`src/domain/favorites.ts`: a pure reducer over snapshots, change pages and batch answers, where each row's library revision decides which answer is newer) and an outbox per target. A change not yet sent is replaced by the next toggle, or dropped when it toggles back. A change that has gone out is kept as it was and sent again until the server answers, so the retry is idempotent (same mutation ID). One batch is in flight at a time, at most 100 mutations. Failures in transit back off (2, 5, 15, then every 30 seconds). A refused mutation is undone on screen with a toast. A refusal that names no mutation sends the rest one at a time to find it.
- **It syncs on focus.** After each batch the store pulls changes. It also pulls when the tab becomes visible (at most every 15 seconds) and when the browser is back online. A changed `history_generation` (the server restored a backup) or an expired cursor takes a new snapshot. Closing the tab with changes unsent asks first (`beforeunload`).
- **A show page's heart is the apps'.** It saves the tape on screen. The show counts as a favorite through the show itself, any of its tapes, or any of their tracks, and taking it out clears all of them (`showFavorite`).
- **The Favorites page is read from the server.** `/favorites` (`src/features/favorites/FavoritesPage.tsx`) reads the snapshot and resolves every target through `POST /api/v4/catalog/resolve` in chunks of 500 (`getLibraryView`, `src/data/library.ts`). Sections: Artists, Shows (a show with its favorited tapes and tracks), Songs, Venues, Tours. Favorites the catalog no longer has are counted, not listed. A heart taken out there shows at once; the row is gone on the next visit. A write calls `router.invalidate()`, so pages kept for Back are read again.

## Where the hearts are

| Kind                  | Where                                                                                                                         |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| artist                | An artist's show list header (`ArtistShowList`)                                                                               |
| show (saves the tape) | The show page's header (`ShowDetail`), the browse view's show header (`PlayingTrackList`)                                     |
| show                  | A show's ⋯ menu (`QueueMenu`)                                                                                                 |
| source                | Each tape card (`TapesColumn`'s `tapeActions`)                                                                                |
| track                 | A track's ⋯ menu (`QueueMenu`)                                                                                                |
| song, imported_song   | The song page's header (`SongDetail`)                                                                                         |
| venue, imported_venue | The venue pages' header (`VenueDetail`)                                                                                       |
| tour                  | None: the web has no tour pages, and its shows carry only a tour's name. The Favorites page lists tours favorited in the apps |

## Boundaries

| Part           | Where                     | Owns                                                                                | Never                                  |
| -------------- | ------------------------- | ----------------------------------------------------------------------------------- | -------------------------------------- |
| Wire, reducer  | `src/domain/favorites.ts` | Contract shapes, the acknowledged library, target helpers                           | Network, React                         |
| Server read    | `src/data/library.ts`     | The per-request snapshot (shared with playlists), the Favorites page's catalog join | Caching across requests                |
| Client service | `src/favorites/` (client) | Transport, the store, the provider, hearts                                          | Importing features, the shell, `data/` |
| Favorites page | `src/features/favorites/` | The page                                                                            | Its own store                          |

`src/ui` components take hearts through slots (`TapesColumn`'s `tapeActions`, `PageHeader`'s `actions`), never by importing them.

## Not in scope

Each of these is its own task if it's wanted:

- A Favorites section at the top of the artists column.
- Favorites filters on years, shows, venues, songs and tours.
- Hearts or markers on rows in shows lists, artist lists, the songs and venues indexes.
- Favorites while signed out, imported on sign-in.
- Live sync between tabs (BroadcastChannel); an outbox that survives a reload.
- Tour hearts (needs tour IDs on show summaries, or tour pages).
- Playlist favorites (the server doesn't take that kind yet).
