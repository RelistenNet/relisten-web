'use server';

import { findArtistById } from '@/data/artists';
import { showById } from '@/data/shows';
import { showContext } from './queue/items';
import type { QueueContext } from './queue/model';

/**
 * A show's tracks as a queue context, for a shows table's row buttons (the
 * rows carry no tracks). Plays the tape the show page opens on: the first
 * in display order. Null for an unknown show or one with nothing playable.
 */
export async function loadShowQueue(showId: unknown): Promise<QueueContext | null> {
  if (typeof showId !== 'string' || !/^[\w-]{1,64}$/.test(showId)) return null;
  const show = await showById.get(showId).catch(() => null);
  const source = show?.sources[0];
  // The directory's artist, else the API's (a collection's search-only performer).
  const artist = show && (await findArtistById(show.artistId).catch(() => null));
  if (!show || !source || !artist) return null;
  const ctx = showContext({ show, source, artistSlug: artist.slug, artistName: artist.name });
  return ctx.items.length ? ctx : null;
}
