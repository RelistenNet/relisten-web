import { describe, expect, it, vi } from 'vitest';
import type { PlaylistSnapshotWire } from '@/domain/playlists';
import { addToPlaylist, copyName, createPlaylist, duplicateRequest } from './commands';
import type { PlaylistTransport } from './transport';

const A = 'playlist_entry_01aaaaaaaaaaaaaaaaaaaaaaaa';
const B = 'playlist_entry_01bbbbbbbbbbbbbbbbbbbbbbbb';

const snapshot: PlaylistSnapshotWire = {
  history_generation: 'g',
  playlist_id: 'playlist_01cccccccccccccccccccccccc',
  revision: 7,
  archived: false,
  updated_at: '2026-11-01T00:00:00Z',
  metadata: { name: 'Fall 77', description: `Start [here](#entry=${B}&t=2:00)` },
  segments: [
    {
      segment_id: 'playlist_segment_1',
      rank: 'a',
      description: 'The opener',
      entries: [
        {
          entry_id: A,
          track_id: 'track_1',
          rank: 'a',
          description: `then [jam](#entry=${B}&t=9:10)`,
        },
        { entry_id: B, track_id: null, rank: 'b', description: 'A note' },
      ],
    },
    { segment_id: 'playlist_segment_2', rank: 'b', entries: [], description: null },
  ],
};

describe('duplicateRequest', () => {
  it('copies every segment and entry under fresh IDs, links following them', () => {
    const request = duplicateRequest(snapshot);
    expect(request.playlist_id).not.toBe(snapshot.playlist_id);
    expect(request.metadata.name).toBe('Fall 77 copy');
    // The empty segment is dropped: the server refuses one.
    expect(request.segments).toHaveLength(1);
    const [segment] = request.segments;
    expect(segment.segment_id).not.toBe('playlist_segment_1');
    expect(segment.description).toBe('The opener');
    const [a, b] = segment.entries;
    expect([a.entry_id, b.entry_id]).not.toContain(A);
    expect([a.entry_id, b.entry_id]).not.toContain(B);
    expect(a.track_id).toBe('track_1');
    expect(b).not.toHaveProperty('track_id');
    expect(a.description).toBe(`then [jam](#entry=${b.entry_id}&t=9:10)`);
    expect(request.metadata.description).toBe(`Start [here](#entry=${b.entry_id}&t=2:00)`);
  });

  it('keeps entries’ ranges and the crossfade, so a copy of chapters is chapters', () => {
    const ranged: PlaylistSnapshotWire = {
      ...snapshot,
      metadata: { ...snapshot.metadata, crossfade_ms: 0 },
      segments: [
        {
          segment_id: 'playlist_segment_1',
          rank: 'a',
          entries: [
            { entry_id: A, track_id: 'track_1', rank: 'a', start_ms: null, end_ms: 214_000 },
            { entry_id: B, track_id: 'track_1', rank: 'b', start_ms: 214_000, end_ms: null },
          ],
        },
      ],
    };
    const request = duplicateRequest(ranged);
    expect(request.metadata.crossfade_ms).toBe(0);
    const [a, b] = request.segments[0].entries;
    expect(a).toMatchObject({ track_id: 'track_1', end_ms: 214_000 });
    expect(a).not.toHaveProperty('start_ms');
    expect(b).toMatchObject({ track_id: 'track_1', start_ms: 214_000 });
    expect(b).not.toHaveProperty('end_ms');
  });

  it('shortens the name, not the suffix, to fit', () => {
    expect(copyName('x'.repeat(100))).toBe(`${'x'.repeat(95)} copy`);
  });

  it('counts an emoji as two, as the editor does, without splitting one', () => {
    const name = copyName(`${'🎵'.repeat(48)}abcd`);
    expect(name.length).toBeLessThanOrEqual(100);
    expect(name).toBe(`${'🎵'.repeat(47)} copy`);
    expect(copyName('🎵'.repeat(50))).toBe(`${'🎵'.repeat(47)} copy`);
  });
});

describe('adding a clip (Add Clip to Playlist)', () => {
  const transport = () =>
    ({
      batch: vi.fn(async () => ({ head_revision: 2 })),
      create: vi.fn(async (r: { playlist_id: string }) => ({
        playlist_id: r.playlist_id,
        revision: 1,
      })),
    }) as unknown as PlaylistTransport & {
      batch: ReturnType<typeof vi.fn>;
      create: ReturnType<typeof vi.fn>;
    };

  it('adds one track from where it was playing, to its end', async () => {
    const t = transport();
    await addToPlaylist(
      { id: 'playlist_1', revision: 1 },
      { trackIds: ['t1'], startMs: 353_400.7 },
      t
    );
    const [, ops] = t.batch.mock.calls[0];
    expect(ops[0].payload.entries).toEqual([
      { entry_id: expect.any(String), track_id: 't1', start_ms: 353_401 },
    ]);
  });

  it('starts a new playlist with the clip', async () => {
    const t = transport();
    await createPlaylist({ name: 'Jams', trackIds: ['t1'], startMs: 60_000 }, t);
    expect(t.create.mock.calls[0][0].segments[0].entries[0]).toMatchObject({ start_ms: 60_000 });
  });

  it('never trims a run of tracks, or from the very start', async () => {
    const t = transport();
    await addToPlaylist({ id: 'p', revision: 1 }, { trackIds: ['t1', 't2'], startMs: 60_000 }, t);
    await addToPlaylist({ id: 'p', revision: 1 }, { trackIds: ['t1'], startMs: 0 }, t);
    for (const [, ops] of t.batch.mock.calls)
      for (const entry of ops[0].payload.entries) expect(entry).not.toHaveProperty('start_ms');
  });
});
