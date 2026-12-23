'use client';

import { usePathname } from '@timber-js/app/client';
import { createContext, use, type ReactNode } from 'react';
import type { QueueItem } from '@/player/queue/model';

/** A track table's visible rows (a song's performances, a show's tracks), in table order: what a row's play button queues. */
type SongQueue = {
  label: string;
  items: QueueItem[];
  /** A public playlist's id: plays of these rows are credited to it (QueueContext.playlistId). */
  playlistId?: string;
  /** A playlist's rows (own or public): its crossfade, in seconds (QueueContext.crossfade). */
  crossfade?: number;
  /** A playlist's rows: the playlist (`playlist_…`), whose edits reach the queue (QueueContext.playlist). */
  playlist?: string;
  /** The page the rows are on, for a playlist's (QueueContext.href); the provider fills it in. */
  href?: string;
};

const SongQueueContext = createContext<SongQueue | null>(null);

export function SongQueueProvider({ children, ...queue }: SongQueue & { children: ReactNode }) {
  // A playlist's rows link back to the page they're on: the URL the listener
  // used (a share code, or the creator's id), which the playlist id can't rebuild.
  const pathname = usePathname();
  const value = queue.playlist ? { ...queue, href: pathname } : queue;
  return <SongQueueContext value={value}>{children}</SongQueueContext>;
}

export const useSongQueue = () => use(SongQueueContext);
