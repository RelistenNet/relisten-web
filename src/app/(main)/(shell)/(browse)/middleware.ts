import { deny, redirect, type MiddlewareContext } from '@timber-js/app/server';
import { isLegacySourceParam, toSourceParam } from '@/lib/sourceParam';
import { findArtistBySlug } from '@/data/artists';
import { collections } from '@/data/collections';
import { resolveLegacySource } from '@/data/legacy';

export default async function middleware(ctx: MiddlewareContext): Promise<Response | void> {
  ctx.headers.set('Cache-Control', 'private, no-cache, no-store');

  // Malformed segments (devtools .map requests, scanners) already 404 in
  // schema.ts, which runs before middleware.
  const { artistSlug } = ctx.segmentParams;
  if (typeof artistSlug !== 'string') return;

  // Static artist shortcuts validate the artist themselves. Rewriting a legacy
  // ?source first would send the client through a second redirect.
  const url = new URL(ctx.req.url);
  if (!ctx.segmentParams.year && url.pathname.split('/').length === 3) return;

  // From the cached artist directory, or a cached lookup for a slug it lacks (a
  // search-only artist, a collection, a typo). The slug can name a collection
  // instead (docs/collections.md), from its cached list; nothing below applies to one.
  const artist = await findArtistBySlug(artistSlug);
  if (!artist) {
    if ((await collections.get()).some((c) => c.slug === artistSlug)) return;
    deny(404);
  }

  // Links shared before v4 carry an integer source id (or a v3 uuid). Point them
  // at the v4 id once, permanently; only these old links pay for the lookup.
  const source = url.searchParams.get('source');

  if (source && isLegacySourceParam(source)) {
    const sourceId = await resolveLegacySource(artist.id, source).catch(() => null);
    if (sourceId) url.searchParams.set('source', toSourceParam(sourceId));
    else url.searchParams.delete('source');
    redirect(`${url.pathname}${url.search}`, { permanent: Boolean(sourceId) });
  }
}
