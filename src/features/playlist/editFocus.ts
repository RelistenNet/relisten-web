import { href } from '@timber-js/app/routes';
import { defineSearchParams } from '@timber-js/app/search-params';
import { z } from 'zod/v4';
import type { PlaylistContent } from '@/domain/playlists';
import { hasProseOwner } from './editOps';
import type { ProseOwner } from './flow';

// Click to edit (docs/playlist-editing.md): a pencil on the owner's read view
// opens the editor with that text's field open, by `?focus=` on the editor's URL.
// Pure, so tested (editFocus.test.ts).

/** What the editor opens on: the title, or a block of prose (as the editor names it). */
export type EditFocus = { kind: 'title' } | ProseOwner;

/** `?focus=`: `title`, `description`, or a block's kind and id (`note:<entry id>`). */
const FOCUS = /^(title|description|(note|intro|text):[\w-]{1,100})$/;

/** The editor's URL state: what it opens on. Anything else is no focus at all. */
export const playlistEditSearchParams = defineSearchParams({
  focus: z.string().max(110).regex(FOCUS).optional().catch(undefined),
});

/** A focus as its `?focus=` value. */
export function focusParam(focus: EditFocus): string {
  switch (focus.kind) {
    case 'title':
      return 'title';
    case 'playlist':
      return 'description';
    case 'segment':
      return `intro:${focus.id}`;
    case 'text':
    case 'note':
      return `${focus.kind}:${focus.id}`;
  }
}

/** A `?focus=` value as a focus; null for none, or one that isn't a focus. */
export function parseFocus(value: string | undefined): EditFocus | null {
  if (!value || !FOCUS.test(value)) return null;
  if (value === 'title') return { kind: 'title' };
  if (value === 'description') return { kind: 'playlist' };
  const [kind, id] = value.split(':');
  return kind === 'intro' ? { kind: 'segment', id } : { kind: kind as 'note' | 'text', id };
}

/**
 * The focus the editor opens on, if the playlist still has it: a pencil's link can
 * be older than the playlist (another tab removed the note), and then it opens on
 * nothing.
 */
export function focusIn(content: PlaylistContent, value: string | undefined): EditFocus | null {
  const focus = parseFocus(value);
  if (!focus || focus.kind === 'title') return focus;
  return hasProseOwner(content, focus) ? focus : null;
}

/** The editor, opening on `focus` if given. */
export const editPlaylistHref = (playlistId: string, focus?: EditFocus) =>
  href(
    '/playlists/[playlist]/edit',
    { playlist: playlistId },
    playlistEditSearchParams.buildSearchParams({ focus: focus && focusParam(focus) })
  );
