'use client';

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
  /** A playlist's page (QueueContext.href), which the player and queue link back to. */
  href?: string;
};

const SongQueueContext = createContext<SongQueue | null>(null);

export function SongQueueProvider({ children, ...queue }: SongQueue & { children: ReactNode }) {
  return <SongQueueContext value={queue}>{children}</SongQueueContext>;
}

export const useSongQueue = () => use(SongQueueContext);
