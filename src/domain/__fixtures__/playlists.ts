// Helpers for the playlist tests (domain, store and editor), so each test reads the same way.
import type { PlaylistContent, PlaylistOp } from '../playlists';

/** The layout, for compact assertions: `s1:e1,e2 | s2:e3`. */
export const shape = (c: PlaylistContent) =>
  c.segments.map((s) => `${s.id}:${s.entries.map((e) => e.id).join(',')}`).join(' | ');

/** An operation, its payload checked against its type. */
export const op = <T extends PlaylistOp['operation_type']>(
  operation_type: T,
  payload: Extract<PlaylistOp, { operation_type: T }>['payload']
) => ({ operation_type, payload }) as PlaylistOp;
