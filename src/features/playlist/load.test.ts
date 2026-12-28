import { describe, expect, it } from 'vitest';
import type { PlaylistCatalog } from '@/data/playlists';
import type { PlaylistContent } from '@/domain/playlists';
import type { Artist, ShowSummary } from '@/domain/types';
import { songRowItem } from '@/player/queue/items';
import { playlistBlocks } from './blocks';
import { resolvePlaylist } from './load';
import { playlistView as viewOf, unresolved } from './rows';
import { isTrackRow, playedLength } from './spec';

const playlistView = (
  playlist: PlaylistContent,
  catalog: PlaylistCatalog,
  artists: Map<string, Artist>
) => viewOf(playlist, resolvePlaylist(playlist, catalog, artists));

const artists = new Map<string, Artist>([
  ['artist_gd', { id: 'artist_gd', slug: 'grateful-dead', name: 'Grateful Dead' } as Artist],
]);

const show: ShowSummary = {
  id: 'show_1',
  artistId: 'artist_gd',
  date: '1977-05-08',
  venue: { name: 'Barton Hall' },
  tapes: 3,
  sbd: true,
  rating: 9.5,
  plays30d: 10,
  addedAt: '2018-10-23T07:00:49Z',
};

const catalog: PlaylistCatalog = {
  tracks: {
    track_a: {
      id: 'track_a',
      sourceId: 'source_1',
      title: 'Scarlet Begonias',
      slug: 'scarlet-begonias',
      duration: 600,
      mp3Url: 'https://example.com/a.mp3',
      showId: 'show_1',
    },
  },
  shows: { show_1: show },
};

const playlist: PlaylistContent = {
  playlistId: 'playlist_1',
  generation: 'gen',
  revision: 3,
  name: 'Cornell',
  segments: [
    {
      id: 'seg_1',
      description: 'The first set',
      entries: [
        { id: 'entry_1', trackId: 'track_a' },
        { id: 'entry_2', trackId: null, description: 'Listen for the jam' },
      ],
    },
    {
      id: 'seg_2',
      entries: [
        // The same track again, and one the catalog doesn't have.
        { id: 'entry_3', trackId: 'track_a', description: 'Again' },
        { id: 'entry_4', trackId: 'track_gone' },
      ],
    },
  ],
};

describe('playlistView', () => {
  const view = playlistView(playlist, catalog, artists);

  it('counts what each entry plays, and gives the playlist’s crossfade in seconds', () => {
    expect(view.duration).toBe(1200);
    expect(view.crossfade).toBe(4);
    const trimmed: PlaylistContent = {
      ...playlist,
      crossfadeMs: 2500,
      segments: [
        { id: 'seg_1', entries: [{ id: 'entry_1', trackId: 'track_a', startMs: 120_000 }] },
        {
          id: 'seg_2',
          entries: [{ id: 'entry_3', trackId: 'track_a', startMs: 60_000, endMs: 90_000 }],
        },
      ],
    };
    const ranged = playlistView(trimmed, catalog, artists);
    expect(ranged.duration).toBe(480 + 30);
    expect(ranged.crossfade).toBe(2.5);
    expect(ranged.rows.filter(isTrackRow).map((r) => songRowItem(r))).toMatchObject([
      { key: 'entry_1', start: 120 },
      { key: 'entry_3', start: 60, end: 90 },
    ]);
  });

  it('keeps every entry in order: tracks, text and unavailable tracks', () => {
    expect(view.rows.map((r) => [r.id, r.kind, r.position])).toEqual([
      ['entry_1', 'track', 1],
      ['entry_2', 'text', 2],
      ['entry_3', 'track', 3],
      ['entry_4', 'unavailable', 4],
    ]);
    expect(view.trackCount).toBe(2);
    expect(view.duration).toBe(1200);
  });

  it('heads only segments with a description', () => {
    expect(view.rows.map((r) => r.segment?.id ?? null)).toEqual(['seg_1', 'seg_1', null, null]);
  });

  it('queues a repeated track once per entry', () => {
    const items = view.rows.flatMap((r) => (isTrackRow(r) ? (songRowItem(r) ?? []) : []));
    expect(items.map((i) => [i.key, i.trackId])).toEqual([
      ['entry_1', 'track_a'],
      ['entry_3', 'track_a'],
    ]);
  });

  it('renders prose, with timestamps that play only entries the catalog has', () => {
    const gone = 'playlist_entry_01k8000000e008000000000004';
    const withLinks: PlaylistContent = {
      ...playlist,
      segments: [
        {
          id: 'seg_1',
          entries: [{ id: 'entry_1', trackId: 'track_a', description: 'Peak at 5:00, not 12:00' }],
        },
        // Prose alone, between groups.
        { id: 'seg_prose', description: `See [the gone one](#entry=${gone}&t=1:00)`, entries: [] },
        { id: 'seg_2', entries: [{ id: gone, trackId: 'track_gone', description: 'At 0:30' }] },
      ],
    };
    const rows = playlistView(withLinks, catalog, artists).rows;
    expect(rows.map((r) => [r.id, r.kind])).toEqual([
      ['entry_1', 'track'],
      ['seg_prose', 'text'],
      [gone, 'unavailable'],
    ]);
    const json = (i: number) => JSON.stringify(rows[i].prose);
    // Within the track's 600s; 12:00 is past it.
    expect(json(0)).toContain('"seek":{"entryId":"entry_1","seconds":300}');
    expect(json(0)).not.toContain('"seconds":720');
    // An unavailable entry can't be played, from its own note or elsewhere.
    expect(json(1)).not.toContain('"seek"');
    expect(json(2)).not.toContain('"seek"');
  });

  it('counts a range past the file’s end as what plays: to the end', () => {
    // track_a is 600 s; a range saved as 5:00–15:00 plays 5:00 to the end.
    const past: PlaylistContent = {
      ...playlist,
      segments: [
        {
          id: 'seg_1',
          entries: [{ id: 'entry_1', trackId: 'track_a', startMs: 300_000, endMs: 900_000 }],
        },
        // And one starting past the end plays the whole file, as the queue does.
        { id: 'seg_2', entries: [{ id: 'entry_3', trackId: 'track_a', startMs: 700_000 }] },
      ],
    };
    const view = playlistView(past, catalog, artists);
    expect(view.duration).toBe(300 + 600);
    expect(view.rows.filter(isTrackRow).map((r) => playedLength(r))).toEqual([300, 600]);
  });

  it('links timestamps only within what a trimmed entry plays', () => {
    const trimmed: PlaylistContent = {
      ...playlist,
      segments: [
        {
          id: 'seg_1',
          entries: [
            {
              id: 'entry_1',
              trackId: 'track_a',
              startMs: 120_000,
              endMs: 360_000,
              description: 'Builds from 3:00 to 5:00; the theme at 1:00 is cut',
            },
          ],
        },
        { id: 'seg_prose', description: 'See [it](#entry=entry_1&t=8:00)', entries: [] },
      ],
    };
    const rows = playlistView(trimmed, catalog, artists).rows;
    const note = JSON.stringify(rows[0].prose);
    expect(note).toContain('"seconds":180');
    expect(note).toContain('"seconds":300');
    expect(note).not.toContain('"seconds":60');
    expect(JSON.stringify(rows[1].prose)).not.toContain('"seek"');
  });

  it('re-renders the prose a trim changes the links of, and only that', () => {
    const E1 = 'playlist_entry_01k8000000e008000000000001';
    const before: PlaylistContent = {
      ...playlist,
      segments: [
        {
          id: 'seg_1',
          description: 'Plain intro',
          entries: [
            {
              id: E1,
              trackId: 'track_a',
              startMs: 120_000,
              endMs: 300_000,
              description: 'From 1:00, 3:00',
            },
          ],
        },
        { id: 'seg_2', description: `Hear [it](#entry=${E1}&t=1:30)`, entries: [] },
      ],
    };
    const resolved = resolvePlaylist(before, catalog, artists);
    expect(unresolved(before, resolved).prose).toEqual([]);
    // Widen it to the file's start, its note unchanged.
    const after: PlaylistContent = {
      ...before,
      segments: [
        {
          ...before.segments[0],
          entries: [{ ...before.segments[0].entries[0], startMs: undefined }],
        },
        before.segments[1],
      ],
    };
    expect(unresolved(after, resolved).prose.toSorted()).toEqual([E1, 'seg_2'].toSorted());
    // Once the server renders it again, 1:00 and the link at 1:30 play.
    const again = resolvePlaylist(after, catalog, artists);
    const rows = viewOf(after, again).rows;
    expect(JSON.stringify(rows[0].prose)).toContain('"seconds":60');
    expect(JSON.stringify(rows[1].prose)).toContain('"seconds":90');
    expect(unresolved(after, again).prose).toEqual([]);
  });

  it('links a track to its show page, on its tape', () => {
    const row = view.rows[0];
    expect(isTrackRow(row) && row.href).toBe('/artists/grateful-dead/shows/1977-05-08?source=1');
  });
});

describe('playlistBlocks', () => {
  const blocks = playlistBlocks(playlistView(playlist, catalog, artists).rows);
  const shape = (b: (typeof blocks)[number]): string =>
    b.kind === 'tracks'
      ? `tracks:${b.rows.map((r) => r.id)}`
      : b.kind === 'section'
        ? `section(${b.items.map(shape)})`
        : b.kind;

  it('boxes a described segment with its entries, and an undescribed one of two', () => {
    expect(blocks.map(shape)).toEqual([
      'section(tracks:entry_1,text)',
      'section(tracks:entry_3,entry_4)',
    ]);
  });
});

describe('tracks the server hasn’t looked up', () => {
  const content = (trackIds: string[]): PlaylistContent => ({
    playlistId: 'playlist_x',
    generation: 'g',
    revision: 1,
    name: 'Mix',
    segments: [{ id: 's1', entries: trackIds.map((t, i) => ({ id: `e${i}`, trackId: t })) }],
  });

  it('tells a track the catalog doesn’t have from one that came in later', () => {
    // Looked up: track_a is there, track_gone isn't.
    const resolved = resolvePlaylist(content(['track_a', 'track_gone']), catalog, artists);
    expect(resolved.missing).toEqual(['track_gone']);
    expect(unresolved(content(['track_a', 'track_gone']), resolved).tracks).toEqual([]);
    // Someone else's edit added track_new: unavailable only until the server looks.
    const later = content(['track_a', 'track_gone', 'track_new']);
    expect(viewOf(later, resolved).rows.at(-1)?.kind).toBe('unavailable');
    expect(unresolved(later, resolved).tracks).toEqual(['track_new']);
  });

  it('marks only the one on its way pending, and counts it nowhere yet', () => {
    const resolved = resolvePlaylist(content(['track_a', 'track_gone']), catalog, artists);
    const view = viewOf(content(['track_a', 'track_gone', 'track_new']), resolved);
    const pending = view.rows.map((r) => (r.kind === 'unavailable' ? !!r.pending : null));
    expect(pending).toEqual([null, false, true]);
    expect(view.trackCount).toBe(1);
  });
});

describe('timestamp links and audio', () => {
  // Real entry IDs: a timestamp link names one.
  it('links a timestamp only to a track the queue would play', () => {
    const silent: PlaylistCatalog = {
      ...catalog,
      tracks: {
        ...catalog.tracks,
        track_silent: { ...catalog.tracks.track_a, id: 'track_silent', mp3Url: null },
      },
    };
    const playlist: PlaylistContent = {
      playlistId: 'playlist_x',
      generation: 'g',
      revision: 1,
      name: 'Mix',
      description:
        'Hear [this](#entry=playlist_entry_01m7tyqs5cep4vgwpf7m05ket2&t=1:00) and [that](#entry=playlist_entry_01m7tyqs5cep4vgwpf7m05ket3&t=1:00).',
      segments: [
        {
          id: 's1',
          entries: [
            { id: 'playlist_entry_01m7tyqs5cep4vgwpf7m05ket2', trackId: 'track_a' },
            { id: 'playlist_entry_01m7tyqs5cep4vgwpf7m05ket3', trackId: 'track_silent' },
          ],
        },
      ],
    };
    const resolved = resolvePlaylist(playlist, silent, artists);
    const kinds = JSON.stringify(resolved.prose.playlist.blocks);
    expect(kinds).toContain('"entryId":"playlist_entry_01m7tyqs5cep4vgwpf7m05ket2"');
    expect(kinds).not.toContain('"entryId":"playlist_entry_01m7tyqs5cep4vgwpf7m05ket3"');
    // It's still a track (not unavailable): only its timestamps stay text.
    expect(resolved.tracks.track_silent).toBeDefined();
  });
});
