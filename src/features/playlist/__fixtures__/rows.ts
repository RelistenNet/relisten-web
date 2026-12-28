// Row fixtures for the playlist layout tests (blocks, flow).
import type { PlaylistTrackGroupRow } from '../blocks';

/** One paragraph of prose: "x". */
export const prose = [
  { type: 'paragraph' as const, children: [{ type: 'text' as const, value: 'x' }] },
];

/** A track row in `segmentId`, with only what the layout reads. */
export const track = (id: string, segmentId: string) =>
  ({ id, segmentId, kind: 'track', segment: null }) as unknown as PlaylistTrackGroupRow;
