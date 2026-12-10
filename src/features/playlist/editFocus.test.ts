import { describe, expect, it } from 'vitest';
import type { PlaylistContent } from '@/domain/playlists';
import { type EditFocus, editPlaylistHref, focusIn, focusParam, parseFocus } from './editFocus';

// s1 (described: e1 with a note) | s2 (prose alone)
const content: PlaylistContent = {
  playlistId: 'playlist_x',
  generation: 'g',
  revision: 1,
  name: 'Mix',
  segments: [
    { id: 's1', description: 'Intro', entries: [{ id: 'e1', trackId: 'a', description: 'Note' }] },
    { id: 's2', description: 'Interlude', entries: [] },
  ],
};

describe('editFocus', () => {
  const all: EditFocus[] = [
    { kind: 'title' },
    { kind: 'playlist' },
    { kind: 'segment', id: 's1' },
    { kind: 'text', id: 's2' },
    { kind: 'note', id: 'e1' },
    { kind: 'text-end', id: 's1' },
  ];

  it('round-trips every focus through its param', () => {
    for (const focus of all) expect(parseFocus(focusParam(focus))).toEqual(focus);
    expect(all.map(focusParam)).toEqual([
      'title',
      'description',
      'intro:s1',
      'text:s2',
      'note:e1',
      'text-end:s1',
    ]);
  });

  it('ignores anything that isn’t a focus', () => {
    for (const bad of [undefined, '', 'nope', 'note:', 'note:a b', 'segment:s1', 'title:x'])
      expect(parseFocus(bad)).toBeNull();
  });

  it('opens on a block only while the playlist still has it', () => {
    expect(focusIn(content, 'note:e1')).toEqual({ kind: 'note', id: 'e1' });
    expect(focusIn(content, 'intro:s1')).toEqual({ kind: 'segment', id: 's1' });
    expect(focusIn(content, 'note:gone')).toBeNull();
    expect(focusIn(content, 'title')).toEqual({ kind: 'title' });
    // New text at a segment's end: while it has entries.
    expect(focusIn(content, 'text-end:s1')).toEqual({ kind: 'text-end', id: 's1' });
    expect(focusIn(content, 'text-end:s2')).toBeNull();
    expect(focusIn(content, 'text-end:gone')).toBeNull();
  });

  it('links to the editor with the focus as a search param', () => {
    expect(editPlaylistHref('playlist_x')).toBe('/playlists/playlist_x/edit');
    expect(editPlaylistHref('playlist_x', { kind: 'note', id: 'e1' })).toBe(
      '/playlists/playlist_x/edit?focus=note%3Ae1'
    );
  });
});
