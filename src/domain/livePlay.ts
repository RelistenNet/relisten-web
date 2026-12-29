import { z } from 'zod/v4';
import { isPlaylistId } from './playlists';
import { isTypeId } from './typeid';

export const livePlayReport = z
  .strictObject({
    track_id: z.string().refine((id) => isTypeId(id, 'track')),
    play_id: z.string().refine((id) => isTypeId(id, 'play')),
    qualified_at: z.iso.datetime(),
    started_at: z.iso.datetime(),
    playlist_id: z.string().refine(isPlaylistId).optional(),
    playlist_entry_id: z
      .string()
      .refine((id) => isTypeId(id, 'playlist_entry'))
      .optional(),
    catalog_duration_ms: z.int32().positive().optional(),
  })
  .refine(
    (play) =>
      (!play.playlist_entry_id || play.playlist_id) &&
      Date.parse(play.started_at) <= Date.parse(play.qualified_at)
  );

export type LivePlayReport = z.infer<typeof livePlayReport>;
