'use client';

import { Link, usePendingNavigation, useRouter } from '@timber-js/app/client';
import {
  ArrowDownIcon,
  AudioWaveformIcon,
  CheckIcon,
  ArrowUpIcon,
  EllipsisIcon,
  EllipsisVerticalIcon,
  GroupIcon,
  ListMusicIcon,
  MergeIcon,
  PencilIcon,
  SplitIcon,
  PlusIcon,
  TextIcon,
  Trash2Icon,
  UndoIcon,
  type LucideIcon,
} from 'lucide-react';
import {
  addTransitionType,
  type ReactNode,
  type RefObject,
  startTransition,
  useDeferredValue,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
  useTransition,
} from 'react';
import { toast } from 'sonner';
import { applyOp, PlaylistOpError } from '@/domain/playlistOps';
import {
  DEFAULT_CROSSFADE_MS,
  PLAYLIST_NAME_MAX,
  type PlaylistContent,
  PlaylistName,
  type PlaylistOp,
} from '@/domain/playlists';
import cn from '@/lib/cn';
import { useSelection } from '@/lib/useSelection';
import { myPlaylistsHref } from '@/lib/searchParams/publicPlaylistsSearchParams';
import { refreshPlaylistQueue } from '@/player/commands';
import { readPlayback, useQueue } from '@/player/hooks';
import { songRowItem } from '@/player/queue/items';
import { TOASTER_ID } from '@/player/toasts';
import {
  createDraftStore,
  type DraftState,
  type DraftStore,
  type GoneReason,
  type Refusal,
  type Settled,
} from '@/playlists/store';
import { playlistTransport } from '@/playlists/transport';
import { useDraft } from '@/playlists/useDraft';
import Checkbox from '@/ui/base/Checkbox';
import SelectionBar, { BAR_BUTTON } from '@/ui/base/SelectionBar';
import type { PlaylistTrackGroupRow } from './blocks';
import {
  groupEntries,
  hasProseOwner,
  type Join,
  joinAfter,
  joinNext,
  splitAt,
  insertText,
  insertTracks,
  moveEntry,
  moveSegmentBy,
  moveToOwnGroup,
  moveEntriesToGroup,
  moveToGroup,
  removeEntries,
  removeText,
  saveProse,
  sourceOf,
} from './editOps';
import AddTracks from './AddTracks';
import PublishControl from './PublishControl';
import { type DragSource, dropOps } from './dragOps';
import MarkdownField, { type FieldAction } from './MarkdownField';
import PlaylistArticle, {
  ComposerFrame,
  MAX_ANIMATED_ROWS,
  MOVE,
  TOUCH_SELECTED_BOX,
  type ArticleSlots,
  type PlaylistCrumb,
} from './PlaylistArticle';
import { type ProseOwner, type Seam, seamInto, seamLabel } from './flow';
import { type EditFocus, focusParam } from './editFocus';
import { takeEditAnchor } from './EditLinks';
import {
  needsServer,
  PLAYLIST_PROSE,
  type PlaylistResolved,
  playlistView,
  unresolved,
} from './rows';
import { isTrackRow } from './spec';
import { usePlaylistDrag } from './usePlaylistDrag';
import {
  MenuContent,
  MenuItem,
  MenuRoot,
  MenuSeparator,
  MenuSubmenuRoot,
  MenuSubmenuTrigger,
  MenuTrigger,
} from '@/ui/base/Menu';

// The editor (docs/playlist-editing.md): the read view's article, laid out from
// a draft, with menus on every cell, prose block and gap. Edits apply at once and
// save in the background (src/playlists/store.ts). Prose is edited as written, in
// a textarea; when the edits are saved the server renders the page again, so
// Markdown and timestamps show as readers will see them.

/** Reopened with the text as written, and why (the server refused it, or its block went). */
type Reopened = {
  draft?: string;
  error?: string;
  /** The waiting draft it shows (its own id: two can wait to reopen in one place). */
  waiting?: number;
};

/** A text field: a block's prose, or new text in the composer. */
type TextField =
  | ({ kind: 'prose'; owner: ProseOwner } & Reopened)
  /** New text, in the composer after a row (by key), or at the end ('end'). */
  | ({ kind: 'composer'; after: string; into?: string } & Reopened);

/**
 * Add Tracks, in the composer after a row (by key), at the start (''), or at the end
 * ('end'); `into` a group when opened from a seam in it or at its end.
 */
type AddingTracks = { kind: 'tracks'; after: string; into?: string };

/** What's open: a text field, Add Tracks, or nothing. */
type Editing = TextField | AddingTracks | null;

/** Text sent from a field: where it was written, to reopen there if it's refused. */
type Sent = { from: TextField; text: string };

/**
 * Text that didn't make it, waiting in its field, and why: refused as written (sent
 * again only once it's changed), or displaced (its block went: fine to send as is).
 */
type Unsent = Sent & { id: number; error?: string; refused: boolean };

const sameOwner = (a: ProseOwner, b: ProseOwner) =>
  a.kind === b.kind && (a.kind === 'playlist' || (b.kind !== 'playlist' && a.id === b.id));

/**
 * Whether a field still has somewhere to open: its block, or the row its composer
 * follows (and the group it was writing into, if it was).
 */
const stillThere = (content: PlaylistContent, from: TextField) =>
  from.kind === 'prose'
    ? hasProseOwner(content, from.owner)
    : (from.into === undefined || content.segments.some((s) => s.id === from.into)) &&
      (from.after === 'end' ||
        from.after === '' ||
        content.segments.some(
          (s) => s.id === from.after || s.entries.some((e) => e.id === from.after)
        ));

const sameField = (a: Editing, b: TextField) =>
  !!a &&
  (a.kind === 'prose'
    ? b.kind === 'prose' && sameOwner(a.owner, b.owner)
    : a.kind === 'composer' && b.kind === 'composer' && a.after === b.after && a.into === b.into);

const hasRow = (content: PlaylistContent, id: string) =>
  content.segments.some((s) => s.id === id || s.entries.some((e) => e.id === id));

/** Where Add Tracks is: the row it was opened after, or the end once that row's gone. */
const tracksAt = (content: PlaylistContent, open: AddingTracks) =>
  open.after === 'end' || open.after === '' || hasRow(content, open.after) ? open.after : 'end';

/**
 * The one removal toast. Its Undo undoes the top step, so it's dismissed as soon
 * as anything else becomes the top step (another edit, Undo) or the editor closes;
 * a second removal replaces it.
 */
const REMOVED_TOAST = 'playlist-removed';

/**
 * The one toast saying the playlist is gone (archived or deleted elsewhere): an edit
 * refused for it, then the editor closing, say it once between them, not twice.
 */
const GONE_TOAST = 'playlist-gone';

const notify = (message: string, id?: string) =>
  toast.error(message, { toasterId: TOASTER_ID, id });

export default function PlaylistEditor({
  initial,
  resolved,
  viewHref,
  doneHref = viewHref,
  publicCode,
  takenDown,
  byline,
  crumb,
  initialFocus,
}: {
  initial: PlaylistContent;
  resolved: PlaylistResolved;
  /** The playlist's page, by its id (an archived one's is there). */
  viewHref: string;
  /** Where Done goes: its page as readers' links have it (its share code while published). */
  doneHref?: string;
  /** Set while it's published. */
  publicCode?: string;
  takenDown: boolean;
  byline: ReactNode[];
  crumb?: PlaylistCrumb;
  /** A pencil's (`?focus=`, checked against the playlist): the field it opens with. */
  initialFocus?: EditFocus;
}) {
  const router = useRouter();
  // One draft per playlist for as long as the page is open; the route keys this by id.
  const [store] = useState(() => createDraftStore(initial, { transport: playlistTransport }));
  const state = useDraft(store);
  // The field you opened. Text that didn't make it waits in `unsent`, oldest first,
  // and shows in its field when no other is open: a refusal never takes the place
  // of a field that's open (which would close it unfinished and send its text
  // again), so refusals can't chase each other.
  // Opened from a pencil, it opens on that text's field; a playlist with nothing in
  // it yet (just created) opens on Add Tracks.
  const [opened, setEditing] = useState<Editing>(() => {
    if (initialFocus?.kind === 'text-end') {
      // + Segment Text's: the composer at the segment's end, into it.
      const segment = initial.segments.find((seg) => seg.id === initialFocus.id);
      const last = segment?.entries.at(-1)?.id;
      return last ? { kind: 'composer', after: last, into: initialFocus.id } : null;
    }
    if (initialFocus && initialFocus.kind !== 'title')
      return { kind: 'prose', owner: initialFocus };
    return initial.segments.length ? null : { kind: 'tracks', after: 'end' };
  });
  useOpenAtPencil(initialFocus);
  const [unsent, setUnsent] = useState<Unsent[]>([]);
  const waiting = unsent[0];
  // Where it reopens is worked out now, not kept: its own field while that's still
  // there, else the composer at the end. (Kept, it went stale: a block deleted while
  // its draft waited left the draft nowhere to open, and nothing could close it.)
  const reopenAt: TextField | null = waiting
    ? stillThere(state.content, waiting.from)
      ? waiting.from
      : { kind: 'composer', after: 'end' }
    : null;
  const editing: Editing =
    opened ??
    (waiting && reopenAt
      ? { ...reopenAt, draft: waiting.text, error: waiting.error, waiting: waiting.id }
      : null);
  // How many wait, for what reads it outside a render (leaving, Done, the editor
  // closing). Kept beside `unsent`, where it changes, not after a render: text
  // handed over as the editor closes waits in a component that won't render again.
  const unsentCount = useRef(0);
  /**
   * Whether what's on screen is all saved, once what's on its way settles; if not,
   * why. The one check before Publish and Done: a save that failed or was refused,
   * or text waiting in its field (refused earlier, or its block gone).
   */
  const unsavedNow = async () =>
    unsavedReason(await store.settle()) ??
    (unsentCount.current
      ? 'Some text you wrote isn’t saved (it’s open, with why). Save or discard it first.'
      : null);
  // Each text edit sent, by the operation itself: the store hands refused
  // operations back as they were, so a refusal reopens the field it came from.
  const sent = useRef(new WeakMap<PlaylistOp, Sent>());
  // The fields holding text not yet handed over (the title, an open text field):
  // leaving the editor takes their text before deciding what's left to save.
  const openFieldsRef = useRef(new Set<() => void>());
  useStoreEvents(store, openFieldsRef, {
    // The server renders the page again only when something waits on it (see
    // `unresolved`), checked in the store's content as it is now: a conflict's
    // refetch lands in the same update as the save, before React renders it.
    onSaved: () => {
      // Saved straight to the User Service, not through a server action: drop
      // the pages Back/Forward would replay from before the save.
      router.invalidate();
      if (needsServer(unresolved(store.getState().content, resolved))) router.refresh();
    },
    // Text that didn't make it (refused, or skipped because its block went elsewhere)
    // waits to reopen; where is worked out when it does (`reopenAt`).
    onRefused: (refused) => {
      for (const op of refused.ops) {
        const hit = sent.current.get(op);
        if (hit) wait({ ...hit, error: refused.error.detail, refused: refused.kind === 'refused' });
      }
    },
    // Closing (the nav bar, Back, a link), once open fields have handed their text
    // over: text that couldn't land has nowhere to wait any more, so say so.
    onClosing: () => {
      if (unsentCount.current) notify('Some text you wrote wasn’t saved.');
    },
    // Closed with a save on its way: once it's in, the page now showing reads it
    // again; if it didn't make it, say so.
    onClosed: (settled) => {
      const reason = unsavedReason(settled);
      if (reason) notify(reason, settled.kind === 'gone' ? GONE_TOAST : undefined);
      else router.refresh();
    },
  });
  // The server's render of saved edits on its way back (router.refresh()).
  const refreshing = usePendingNavigation((to, from) => to.href === from.href);
  // Whether the editor is still what's open: mounted, with no navigation away on its
  // way. Done reads it after waiting on a save, so it never pulls you back.
  const leaving = usePendingNavigation((to, from) => to.href !== from.href);
  const here = useRef(false);
  useEffect(() => {
    here.current = !leaving;
    return () => {
      here.current = false;
    };
  }, [leaving]);
  // Archived or deleted elsewhere: nothing more saves, and this is the way out.
  const exit = state.gone && goneExit(state.gone, viewHref);
  useSaveToast({ state, refreshing, exit, onRetry: () => store.retry() });

  // The playlist as laid out. A move (anything that rearranges it: a drop, a menu's
  // move, a removal, an undo) is made in a transition typed MOVE: until that renders,
  // the rows stay where they were (the deferred copy), and its render slides them to
  // their new places (ViewTransition in PlaylistArticle). Anything else is laid out at
  // once, with nothing animating: text written, a save coming back, the server's
  // render. A long playlist doesn't animate at all (its rows aren't named).
  const [moving, startMove] = useTransition();
  const deferred = useDeferredValue(state.content);
  const rows = state.content.segments.reduce((n, s) => n + Math.max(1, s.entries.length), 0);
  const laidOut = moving && rows <= MAX_ANIMATED_ROWS ? deferred : state.content;
  /** Makes a change to the draft as a move: its rows slide. */
  const asMove = <T,>(change: () => T): T => {
    let result!: T;
    startMove(() => {
      result = change();
    });
    // Typed after, not in it: React keeps a type only for a transition already on its
    // way (the move's), and the draft's own update isn't one (a store's renders at once).
    startTransition(() => addTransitionType(MOVE));
    return result;
  };

  /**
   * Applies edits (as one undo step); an edit the server would refuse says why
   * instead. `editText` for a field's text, which lands where it was written.
   */
  const apply = (ops: (PlaylistOp | null)[]): PlaylistOp[] => {
    // A removal's toast undoes the top step: once anything else is, it's gone.
    toast.dismiss(REMOVED_TOAST);
    try {
      return store.edit(...ops.filter((op) => op !== null));
    } catch (err) {
      if (!(err instanceof PlaylistOpError)) throw err;
      notify(err.message, store.getState().status === 'gone' ? GONE_TOAST : undefined);
      return [];
    }
  };
  const edit = (...ops: (PlaylistOp | null)[]) => asMove(() => apply(ops));
  const editText = (op: PlaylistOp) => apply([op]);
  const content = state.content;
  // Not saving, and not about to on its own: failed (Retry), or gone.
  const stuck = state.status === 'error' || state.status === 'gone';
  const root = useRef<HTMLDivElement>(null);
  useWarnBeforeLeaving(store, root, unsentCount);
  // The queue holds copies of this playlist's entries: each change to the draft
  // (an edit, an undo, a save coming back) reaches them, the one playing too.
  const syncQueue = useEffectEvent(() => {
    const now = playlistView(store.getState().content, resolved);
    refreshPlaylistQueue(
      now.playlistId,
      now.rows.flatMap((r) => (isTrackRow(r) ? (songRowItem(r) ?? []) : [])),
      now.crossfade
    );
  });
  useEffect(() => store.subscribe(() => syncQueue()), [store]);
  // And when the server's lookups come back: a track added before it was
  // looked up joins the queue once it's playable.
  useEffect(() => syncQueue(), [resolved]);
  useNearestSeam(root);
  useTouchSelection(root);
  // What's being dragged: the flow lays out its drop zones while it is.
  const [dragging, setDragging] = useState<DragSource | null>(null);
  // Where the composer is: after a row's key ('end' for the Add zone at the end).
  const composerAt =
    editing?.kind === 'composer'
      ? editing.after
      : editing?.kind === 'tracks'
        ? tracksAt(content, editing)
        : null;
  usePlaylistDrag({
    root,
    dragging,
    // A drop only where it would change something (no indicator elsewhere).
    canDrop: (source, target) => dropOps(content, source, target).length > 0,
    onDragChange: setDragging,
    // One drop can be two edits (text changing how it's stored): one undo step.
    onDrop: (source, target) => {
      const ops = dropOps(content, source, target);
      // Text moved as text is a copy placed, then the original removed. The copy is
      // registered like a field's save, so if its place is gone by the time it's
      // saved (another tab's edit, met on a replay), it comes back as a draft; and
      // the pair is only sent if the copy applies here, so the original never goes
      // without it.
      const [place] = ops;
      const text =
        source.kind === 'prose' && place && 'entries' in place.payload
          ? (place.payload.entries.find((e) => e.description)?.description ??
            ('description' in place.payload ? place.payload.description : undefined))
          : undefined;
      if (text) {
        if (applyOp(store.getState().content, place).status !== 'applied') return;
        sent.current.set(place, { from: { kind: 'composer', after: 'end' }, text });
      }
      edit(...ops);
    },
  });
  const view = playlistView(laidOut, resolved);
  const timestampTargets = view.rows.flatMap((r) =>
    r.kind === 'track'
      ? [{ entryId: r.id, title: r.trackTitle ?? 'Track', duration: r.songDuration ?? undefined }]
      : []
  );
  /**
   * Text that didn't make it, to wait (in order) to reopen in its field. Each is its
   * own draft: two can reopen in one place (the composer at the end) and both wait.
   */
  const drafts = useRef(0);
  const wait = (draft: Omit<Unsent, 'id'>) => {
    const { kind } = draft.from;
    // Where it reopens (and, for new text, the group it was going into), without
    // what it carried when it was last open.
    const from: TextField =
      kind === 'prose'
        ? { kind, owner: draft.from.owner }
        : { kind, after: draft.from.after, into: draft.from.into };
    const id = ++drafts.current;
    unsentCount.current++;
    setUnsent((list) => [...list, { ...draft, from, id }]);
  };

  /**
   * The one way a field's text reaches the playlist, however the field closes:
   * finished (blur, ⌘↵, a toolbar action), interrupted (another field opened, its
   * block went, the editor closed), or discarded (Escape: `text` null). Where it
   * lands is decided against the store's content as it is now, not the last
   * render's, and the store says whether the edit applied. Text that can't land
   * (its block, or the section it was going into, is gone) isn't dropped: it waits
   * as a draft, visibly, until it's sent or discarded. So text is always either
   * saved, waiting, or discarded on purpose.
   */
  const commitText = (
    from: TextField,
    text: string | null,
    how: 'finished' | 'interrupted',
    /** The edit for `text`, against `now`: null for no change, 'gone' for nowhere to go. */
    toOp: (now: PlaylistContent, text: string) => PlaylistOp | null | 'gone'
  ) => {
    const close = () => setEditing((open) => (sameField(open, from) ? null : open));
    // The waiting draft this field shows, if it shows one.
    const draft =
      from.waiting === undefined ? undefined : unsent.find((u) => u.id === from.waiting);
    // Unchanged, a draft keeps waiting: closed unfinished, or refused as written
    // (the server would only refuse it again).
    if (draft && text === draft.text && (how === 'interrupted' || draft.refused)) return close();
    // Closed: it's done waiting (sent, kept anew below, or discarded).
    if (draft) {
      unsentCount.current--;
      setUnsent((list) => list.filter((u) => u.id !== draft.id));
    }
    close();
    if (text === null) return;
    const op = toOp(store.getState().content, text);
    if (op === null) return;
    // Laid out at once (editText), in the render that closes the field: its text
    // takes the field's place.
    if (op !== 'gone' && editText(op).includes(op)) {
      sent.current.set(op, { from, text });
      return;
    }
    if (text.trim())
      wait({
        from,
        text,
        error: 'What you were editing was removed. Your text is here.',
        refused: false,
      });
  };

  /**
   * A track chosen in Add Tracks, where it's open. It stays open, cleared, for the
   * next: after a row, it moves down under the track just added, so the next goes
   * after that one, in the order they're chosen. Laid out at once, like text (it
   * isn't a move); undo takes it out. Whether it went in (the picker clears if so).
   */
  const addTrack = (open: AddingTracks, trackId: string): boolean => {
    const now = store.getState().content;
    const at = tracksAt(now, open);
    const op =
      at === 'end'
        ? insertTracks(now, null, [trackId])
        : insertTracks(now, at, [trackId], undefined, open.into);
    if (!op || !apply([op]).includes(op)) return false;
    const [added] = 'entries' in op.payload ? op.payload.entries : [];
    if (at !== 'end' && added)
      setEditing({ kind: 'tracks', after: added.entry_id, into: open.into });
    return true;
  };

  /**
   * Closes Add Tracks (Escape, Done), and puts focus where it opens again, so the
   * keyboard carries on from there: the Add Tracks row at the end, or else the seam
   * it was opened at (its + is back once it's closed), or the menu (with Add Tracks
   * Below) of the row it was after. Once that's rendered.
   */
  const closeTracks = (focusOn: 'end' | string | undefined) => {
    setEditing((current) => (current?.kind === 'tracks' ? null : current));
    requestAnimationFrame(() => {
      const find = (selector: string) => root.current?.querySelector<HTMLElement>(selector);
      const target =
        focusOn === 'end'
          ? find('[data-add-tracks]')
          : focusOn !== undefined
            ? (find(`[data-seam="${CSS.escape(focusOn)}"]`) ??
              find(`[data-row-id="${CSS.escape(focusOn)}"] [data-edit-menu]`))
            : null;
      target?.focus();
    });
  };

  const removed = (what: string, ...ops: PlaylistOp[]) => {
    if (!edit(...ops).length) return;
    toast(`Removed ${what}`, {
      id: REMOVED_TOAST,
      toasterId: TOASTER_ID,
      action: { label: 'Undo', onClick: () => asMove(() => store.undo()) },
    });
  };
  const undo = () => {
    toast.dismiss(REMOVED_TOAST);
    asMove(() => store.undo());
  };
  // Nor does it outlive the editor.
  useEffect(() => () => void toast.dismiss(REMOVED_TOAST), []);
  // The groups a track can move into (each box: two or more entries, or writing).
  const groups = content.segments.filter(
    (s) => s.entries.length > 1 || (s.description && s.entries.length > 0)
  );
  // Tracks checked to act on together, in playlist order.
  const trackIds = useMemo(
    () => view.rows.flatMap((r) => (r.kind === 'text' ? [] : [r.id])),
    [view.rows]
  );
  const selection = useSelection(trackIds);
  // Edits made while saving's failed still go (on Retry); once it's gone, none do.
  const gone = state.status === 'gone';
  const bulk = (ops: PlaylistOp[]) => {
    edit(...ops);
    selection.clear();
  };
  /** A group's name in a menu: its intro's first line, else its first track's title. */
  const groupName = (segmentId: string) =>
    firstLine(content.segments.find((s) => s.id === segmentId)?.description) ||
    view.rows.flatMap((r) => (r.segmentId === segmentId && r.kind === 'track' ? [r] : []))[0]
      ?.trackTitle ||
    'Segment';

  /**
   * What a text block's field offers besides editing (its block has no menu, so
   * nothing takes room beside it): moves, and removal. A move saves the text first;
   * a removal discards it.
   */
  const proseActions = (owner: ProseOwner): FieldAction[] => {
    if (owner.kind === 'segment')
      return [
        {
          label: 'Remove Segment Note',
          icon: Trash2Icon,
          discard: true,
          run: () => edit(saveProse(content, owner, '')),
        },
      ];
    if (owner.kind !== 'text') return [];
    const alone = content.segments.some((seg) => seg.id === owner.id);
    const by = (d: -1 | 1) =>
      alone ? moveSegmentBy(content, owner.id, d) : moveEntry(content, owner.id, d);
    const up = by(-1);
    const down = by(1);
    return [
      { label: 'Move Up', icon: ArrowUpIcon, disabled: !up, run: () => edit(up) },
      { label: 'Move Down', icon: ArrowDownIcon, disabled: !down, run: () => edit(down) },
      {
        label: 'Remove',
        icon: Trash2Icon,
        discard: true,
        run: () => removed('the text', removeText(content, owner.id)),
      },
    ];
  };

  const slots: ArticleSlots = {
    title: (
      <TitleInput
        autoFocus={initialFocus?.kind === 'title'}
        openFieldsRef={openFieldsRef}
        name={content.name}
        onSave={(name) => {
          const parsed = PlaylistName.safeParse(name);
          if (!parsed.success) return notify(parsed.error.issues[0]?.message ?? 'Check the name.');
          if (parsed.data !== content.name)
            editText({ operation_type: 'update_metadata', payload: { name: parsed.data } });
        }}
      />
    ),

    prose: (owner) => {
      if (editing?.kind !== 'prose') return undefined;
      const open = editing;
      const field = (target: ProseOwner, label: string) => {
        const from = { kind: 'prose', owner: target, waiting: open.waiting } as const;
        const toProse = (now: PlaylistContent, text: string) =>
          hasProseOwner(now, target) ? saveProse(now, target, text) : 'gone';
        return (
          <MarkdownField
            // A fresh field per draft: the next one waiting doesn't inherit this one's text.
            key={open.waiting ?? 'open'}
            openFieldsRef={openFieldsRef}
            actions={proseActions(target)}
            label={label}
            // Nothing written yet (+ Track Note, + Segment Note): the field is new room, so its
            // toolbar is in it too, hiding nothing; text edited in place floats it.
            toolbar={sourceOf(content, target) ? 'float' : 'inline'}
            initial={open.draft ?? sourceOf(content, target)}
            error={open.error}
            limit={target.kind === 'playlist' ? 1000 : 2000}
            timestampTargets={timestampTargets}
            ownEntryId={target.kind === 'note' ? target.id : undefined}
            onDone={(text) => commitText(from, text, 'finished', toProse)}
            onInterrupted={(text) => commitText(from, text, 'interrupted', toProse)}
          />
        );
      };
      if (!sameOwner(editing.owner, owner)) return undefined;
      return field(owner, FIELD_LABEL[owner.kind]);
    },

    editProse: (owner) => setEditing({ kind: 'prose', owner }),

    saving: !stuck,

    // Waiting on the server's render, unless saving it failed (the toolbar says so).
    prosePending: (owner) =>
      !stuck &&
      view.unresolved.prose.includes(owner.kind === 'playlist' ? PLAYLIST_PROSE : owner.id),

    // A track's checkbox, on its dot.
    select: (row) => (
      <Checkbox
        checked={selection.isSelected(row.id)}
        onChange={(_, { shift }) => selection.toggle(row.id, { range: shift })}
        label={`Select ${row.kind === 'track' ? (row.trackTitle ?? 'track') : 'track'}`}
        // A hit area wider than the box it draws (the rail is only 20px).
        className="relative before:absolute before:-inset-1 before:content-['']"
      />
    ),

    // A card's Edit menu, in the read view's ⋯ place.
    cellMenu: (row) => (
      <CellMenu
        row={row}
        groups={groups.filter((s) => s.id !== row.segmentId)}
        hasNote={!!row.description}
        onNote={() => setEditing({ kind: 'prose', owner: { kind: 'note', id: row.id } })}
        onAddTracksBelow={() => setEditing({ kind: 'tracks', after: row.id })}
        onEdit={edit}
        // Worked out when the menu opens, not for every row on every render.
        moves={() => ({
          up: moveEntry(content, row.id, -1),
          down: moveEntry(content, row.id, 1),
          ownGroup: moveToOwnGroup(content, row.id),
        })}
        onRemove={() =>
          removed('the track', { operation_type: 'delete_entry', payload: { entry_id: row.id } })
        }
        moveToGroup={(segmentId) => moveToGroup(row.id, segmentId)}
        groupName={groupName}
        ranges={
          row.kind === 'track'
            ? {
                trackId: row.track.id,
                join: joinAfter(content, row.id)?.kind,
                onSplit: (ms) => {
                  const ops = splitAt(
                    content,
                    row.id,
                    ms,
                    (row.songDuration ?? 0) * 1000 || undefined
                  );
                  if (ops) apply(ops);
                  else notify('Too close to the start or end to split there.');
                },
                onJoin: () => apply(joinNext(content, row.id) ?? []),
              }
            : undefined
        }
      />
    ),

    // A card's scrubber is its trim control: each change saved as it's made.
    onTrim: (row, { startMs, endMs }) =>
      apply([
        {
          operation_type: 'update_entry',
          payload: { entry_id: row.id, start_ms: startMs, end_ms: endMs },
        },
      ]),

    // + Segment Text: the composer at a segment's end, into it (its end seam's Add Text to Segment).
    segmentText: ({ segmentId, after }) => setEditing({ kind: 'composer', after, into: segmentId }),

    // A seam's +: text or tracks inserted there (into its group, if it's in one).
    // None while dragging: the drop indicators say where things go then.
    seam: dragging
      ? undefined
      : (seam) => (
          <SeamMenu
            seam={seam}
            onInsert={(what, below) =>
              setEditing({
                kind: what === 'text' ? 'composer' : 'tracks',
                after: seam.after,
                into: seamInto(seam, below),
              })
            }
          />
        ),

    // A section's or group's menu, at its box's corner.
    boxMenu: ({ segmentId }) => (
      <BoxMenu
        hasIntro={!!content.segments.find((s) => s.id === segmentId)?.description}
        moves={() => ({
          up: moveSegmentBy(content, segmentId, -1),
          down: moveSegmentBy(content, segmentId, 1),
        })}
        onEdit={edit}
        onIntro={() => setEditing({ kind: 'prose', owner: { kind: 'segment', id: segmentId } })}
        onRemove={() =>
          removed('the segment', {
            operation_type: 'delete_segment',
            payload: { segment_id: segmentId },
          })
        }
      />
    ),

    // What dragging a row or box moves, and its drag image's label.
    drag: (target) => {
      if ('rows' in target)
        return target.segmentId && target.tone
          ? {
              source: { kind: 'segment', id: target.segmentId },
              label: 'Segment',
            }
          : undefined;
      if (target.kind === 'track')
        return {
          source: { kind: 'entry', id: target.row.id },
          label:
            target.row.kind === 'track'
              ? (target.row.trackTitle ?? 'Track')
              : target.row.pending
                ? 'Track'
                : 'Unavailable track',
        };
      if (target.kind === 'prose' && target.owner.kind !== 'playlist')
        return { source: target.drag, label: firstLine(sourceOf(content, target.owner)) || 'Text' };
      return undefined;
    },

    flow: {
      // The Add zone at the end is always there; elsewhere the composer is laid out.
      insertAfter: composerAt !== null && composerAt !== 'end' ? composerAt : null,
      insertInto:
        editing?.kind === 'composer' || (editing?.kind === 'tracks' && composerAt !== 'end')
          ? (editing.into ?? null)
          : null,
      // A group's (or lone track's) first intro: laid out where it will show.
      intro:
        editing?.kind === 'prose' && editing.owner.kind === 'segment' ? editing.owner.id : null,
    },

    gap: (at) => {
      // The composer's row, or the Add zone at the end.
      const open =
        editing?.kind === 'composer' && editing.after === at.key && editing.into === at.into
          ? editing
          : null;
      // New text where the composer is: if what it was going into is gone by then, the
      // edit doesn't apply, and commitText keeps it.
      const done = (text: string | null, how: 'finished' | 'interrupted') =>
        commitText(
          { kind: 'composer', after: at.key, into: at.into, waiting: open?.waiting },
          text,
          how,
          (now, t) => insertText(now, at, t)
        );
      const tracks =
        editing?.kind === 'tracks' &&
        composerAt === at.key &&
        (composerAt === 'end' ? undefined : editing.into) === at.into
          ? editing
          : null;
      const tracksField = tracks && (
        <AddTracks
          inPlaylist={(trackId) =>
            content.segments.some((s) => s.entries.some((e) => e.trackId === trackId))
          }
          onAdd={(trackId) => addTrack(tracks, trackId)}
          onClose={() => closeTracks(composerAt ?? undefined)}
        />
      );
      const textField = open && (
        <ComposerFrame>
          <MarkdownField
            // A fresh field per draft: the next one waiting doesn't inherit this one's text.
            key={open.waiting ?? 'open'}
            openFieldsRef={openFieldsRef}
            label="New text"
            toolbar="inline"
            initial={open.draft ?? ''}
            error={open.error}
            limit={2000}
            timestampTargets={timestampTargets}
            onDone={(text) => done(text, 'finished')}
            onInterrupted={(text) => done(text, 'interrupted')}
          />
        </ComposerFrame>
      );
      // After a row: what's being added there. At the end: a row each to add tracks and
      // to write, each giving way to its field while it's open.
      if (at.key !== 'end') return tracksField || textField || null;
      return (
        <div className="flex flex-col gap-2">
          {tracksField || (
            <AddRow
              icon={ListMusicIcon}
              onClick={() => setEditing({ kind: 'tracks', after: 'end' })}
              data-add-tracks=""
            >
              Add Tracks
            </AddRow>
          )}
          {textField || (
            <AddRow icon={PlusIcon} onClick={() => setEditing({ kind: 'composer', after: 'end' })}>
              Add Text
            </AddRow>
          )}
        </div>
      );
    },

    toolbar: (
      <div className="flex items-center gap-2 text-sm">
        {!content.description && (
          <button
            type="button"
            onClick={() => setEditing({ kind: 'prose', owner: { kind: 'playlist' } })}
            className={TOOL}
          >
            <TextIcon className="size-4" aria-hidden />
            Add Description
          </button>
        )}
        <CrossfadeMenu
          ms={content.crossfadeMs ?? DEFAULT_CROSSFADE_MS}
          onChange={(ms) =>
            apply([{ operation_type: 'update_metadata', payload: { crossfade_ms: ms } }])
          }
        />
        <button type="button" onClick={undo} disabled={!state.canUndo} className={TOOL}>
          <UndoIcon className="size-4" aria-hidden />
          Undo
        </button>
      </div>
    ),
  };

  return (
    <div className="flex flex-col gap-6">
      {/* What's being dragged fades where it was. */}
      <div ref={root} className="[&_[data-dragging]]:opacity-40">
        <PlaylistArticle
          view={view}
          byline={byline}
          crumb={crumb}
          slots={slots}
          actions={
            <>
              <Link
                // Gone elsewhere, there's nothing to wait for: Done is the way out
                // (and closing says what wasn't saved).
                href={exit ? exit.href : doneHref}
                // Back to the page at the same place: it's laid out as the editor is.
                scroll={false}
                // With a save on its way, the playlist's page would read the old
                // version: wait for it. With anything unsaved, stay, saying why.
                onNavigate={(e) => {
                  const { status } = store.getState();
                  if (status === 'gone' || (status === 'saved' && !unsent.length)) return;
                  e.preventDefault();
                  // A save can take a while (retries): by the time it's in, you may
                  // have gone elsewhere, and Done mustn't pull you back.
                  const from = window.location.href;
                  void unsavedNow().then((reason) => {
                    if (!here.current || window.location.href !== from) return;
                    if (reason) notify(reason);
                    else void router.push(doneHref, { scroll: false });
                  });
                }}
                className="header-action-primary"
              >
                Done
              </Link>
              <PublishControl
                beforePublish={unsavedNow}
                playlistId={initial.playlistId}
                publicCode={publicCode}
                takenDown={takenDown}
              />
            </>
          }
        />
      </div>
      <SelectionBar selection={selection} total={trackIds.length} noun={['track', 'tracks']}>
        <MenuRoot>
          <MenuTrigger
            className={BAR_BUTTON}
            // A lone segment is the whole playlist: there's nowhere else to add them.
            disabled={gone || !groups.length || content.segments.length < 2}
          >
            <GroupIcon className="size-4" aria-hidden />
            Add to Segment
          </MenuTrigger>
          <MenuContent side="top">
            {groups.map((s) => (
              <MenuItem
                key={s.id}
                // Not where they already are: the end of that segment, in order.
                disabled={!moveEntriesToGroup(content, selection.ids, s.id).length}
                onClick={() => bulk(moveEntriesToGroup(content, selection.ids, s.id))}
              >
                <span className="truncate">{groupName(s.id)}</span>
              </MenuItem>
            ))}
          </MenuContent>
        </MenuRoot>
        <button
          type="button"
          className={BAR_BUTTON}
          // Not when they're a whole segment already (a lone track is one).
          disabled={gone || !groupEntries(content, selection.ids, () => '').length}
          onClick={() => bulk(groupEntries(content, selection.ids))}
        >
          <GroupIcon className="size-4" aria-hidden />
          Move to New Segment
        </button>
        <button
          type="button"
          className={BAR_BUTTON}
          disabled={gone}
          onClick={() => {
            const n = selection.count;
            removed(
              n === 1 ? 'the track' : `${n} tracks`,
              ...removeEntries(content, selection.ids)
            );
            selection.clear();
          }}
        >
          <Trash2Icon className="size-4" aria-hidden />
          Remove
        </button>
      </SelectionBar>
    </div>
  );
}

const firstLine = (text?: string) => (text ?? '').split('\n')[0].slice(0, 40);

/** What each kind of prose is called in its field (its accessible name). */
const FIELD_LABEL: Record<ProseOwner['kind'], string> = {
  playlist: 'Description',
  segment: 'Segment note',
  text: 'Text',
  note: 'Track note',
};

/** The crossfades offered: Off, and a few lengths (the server takes 0–12 s). */
const CROSSFADES_MS = [0, 2000, 4000, 8000];

const crossfadeLabel = (ms: number) => (ms ? `${ms / 1000} s` : 'Off');

/**
 * The playlist's crossfade: how long joins that aren't seamless fade
 * (docs/playlist-ranges.md). Seamless joins, a chapter's seam or a set's segue,
 * never fade.
 */
function CrossfadeMenu({ ms, onChange }: { ms: number; onChange: (ms: number) => void }) {
  return (
    <MenuRoot>
      <MenuTrigger className={TOOL} aria-label={`Crossfade: ${crossfadeLabel(ms)}`}>
        <AudioWaveformIcon className="size-4" aria-hidden />
        Crossfade: {crossfadeLabel(ms)}
      </MenuTrigger>
      <MenuContent align="end">
        {CROSSFADES_MS.map((option) => (
          <MenuItem
            key={option}
            icon={option === ms ? CheckIcon : undefined}
            onClick={() => onChange(option)}
          >
            {crossfadeLabel(option)}
          </MenuItem>
        ))}
      </MenuContent>
    </MenuRoot>
  );
}

const TOOL = `
  inline-flex items-center gap-1.5 rounded-lg border border-hairline px-2.5 py-1.5 text-sm
  font-medium text-text-secondary transition-colors hover:bg-surface-hover
  hover:text-text-primary disabled:opacity-40 disabled:hover:bg-transparent
`;

/**
 * Why what's on screen isn't what the server has, once a save settles: null when
 * it is. The one answer for everything that needs the server caught up (Publish,
 * Done, the editor closing).
 */
function unsavedReason(settled: Settled): string | null {
  switch (settled.kind) {
    case 'saved':
      return null;
    case 'gone':
      return `${GONE_MESSAGE[settled.reason]}: your latest edits weren’t saved.`;
    case 'refused':
      return `Your latest edit wasn’t saved: ${settled.refusal.error.detail ?? 'it was refused'}.`;
    case 'failed':
      return settled.error.kind === 'signed-out'
        ? 'Your latest edits aren’t saved: sign in, then Retry.'
        : 'Your latest edits aren’t saved yet. Retry them first.';
  }
}

const GONE_MESSAGE: Record<GoneReason, string> = {
  'archived': 'This playlist was archived elsewhere',
  'not-found': 'This playlist was deleted, or isn’t yours to edit',
};

/**
 * Where to go once the playlist can't be edited: its page, archived (where it can
 * be unarchived), or your playlists, when it's gone.
 */
function goneExit(reason: GoneReason, viewHref: string) {
  return reason === 'archived'
    ? { href: viewHref, label: 'Open Playlist' }
    : { href: myPlaylistsHref(), label: 'My Playlists' };
}

/**
 * Calls back when the draft's edits are all saved (the server renders the page
 * again), when the server refuses some (422), and when the editor closes with a
 * save still on its way, once it settles (Done is a client navigation, as are
 * the nav bar and Back: beforeunload sees none of them).
 */
function useStoreEvents(
  store: DraftStore,
  openFieldsRef: RefObject<Set<() => void>>,
  handlers: {
    onSaved: () => void;
    onRefused: (refused: Refusal) => void;
    /** Closing, after open fields have handed their text over. */
    onClosing: () => void;
    onClosed: (settled: Settled) => void;
  }
) {
  const onSaved = useEffectEvent(handlers.onSaved);
  const onRefused = useEffectEvent(handlers.onRefused);
  const onClosing = useEffectEvent(handlers.onClosing);
  const onClosed = useEffectEvent(handlers.onClosed);
  useEffect(() => {
    let previous = store.getState();
    const unsubscribe = store.subscribe(() => {
      const state = store.getState();
      if (state.status === 'saved' && previous.status !== 'saved') onSaved();
      if (state.refused && state.refused !== previous.refused) onRefused(state.refused);
      previous = state;
    });
    return () => {
      unsubscribe();
      // Open fields' text first (unmount order doesn't decide it), then whatever is
      // still on its way.
      // oxlint-disable-next-line react-hooks/exhaustive-deps -- the fields open now, on purpose
      for (const handOver of openFieldsRef.current) handOver();
      onClosing();
      if (store.getState().status !== 'saved') void store.settle().then(onClosed);
    };
  }, [store, openFieldsRef]);
}

/**
 * Opened from a pencil: once its field is open (and focused, by autofocus), keeps
 * its text where the pencil's was on screen. The editor is laid out as the read
 * view, and the navigation kept the scroll position, so this is a nudge at most
 * (the toolbars can wrap differently on a phone); a link from elsewhere (no
 * pencil clicked) brings the field into view instead. Once, on mount.
 */
function useOpenAtPencil(focus: EditFocus | undefined) {
  useEffect(() => {
    if (!focus) return;
    const field = document.activeElement;
    if (!(field instanceof HTMLTextAreaElement)) return;
    const top = takeEditAnchor(focusParam(focus));
    // A prose field's text sits 4px into it (MarkdownField: its padding, offset by a
    // margin); the title's at its top.
    const text = field.getBoundingClientRect().top + (focus.kind === 'title' ? 0 : 4);
    if (top === null) field.scrollIntoView({ block: 'center' });
    else if (Math.abs(text - top) > 1) scrollParent(field).scrollBy(0, text - top);
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- on mount: the field it opened with
  }, []);
}

/** What scrolls an element: its nearest scrolling ancestor (the content column, on desktop), or the page. */
function scrollParent(el: Element): Element {
  for (let p = el.parentElement; p; p = p.parentElement) {
    const { overflowY } = getComputedStyle(p);
    if (/auto|scroll/.test(overflowY) && p.scrollHeight > p.clientHeight) return p;
  }
  return document.scrollingElement ?? document.documentElement;
}

/**
 * On touch screens: marks the card, and the group, last tapped (`data-selected`), so
 * their pills show there and nowhere else (TOUCH_SELECTED_CELL/BOX). Written to the
 * DOM from the tap, never React state. A tap elsewhere clears it. A tap on a card
 * that isn't selected yet only selects it: its click-anywhere play is held back
 * (the play button, links and menus work as ever, and select it too).
 */
function useTouchSelection(root: RefObject<HTMLElement | null>) {
  useEffect(() => {
    let selected: Element[] = [];
    // Whether the tap now under way landed on a card that was already selected.
    let wasSelected = false;
    let touch = false;
    const select = (next: Element[]) => {
      for (const el of selected) if (!next.includes(el)) el.removeAttribute('data-selected');
      // "true": what Tailwind's data-selected variant matches.
      for (const el of next) el.setAttribute('data-selected', 'true');
      selected = next;
    };
    const down = (e: PointerEvent) => {
      touch = e.pointerType !== 'mouse';
      if (!touch) return;
      const target = e.target as Element;
      const inFlow = root.current?.contains(target) && target.closest('[data-flow]');
      const card = inFlow ? target.closest('[data-card]') : null;
      const box = inFlow ? target.closest('[data-box]') : null;
      wasSelected = !!card?.hasAttribute('data-selected');
      select([card, box].filter((el): el is Element => !!el));
    };
    // Capture, before React's handlers: a first tap on a card's click-anywhere area
    // (an aria-hidden button over it) selects it without playing.
    const click = (e: MouseEvent) => {
      if (!touch || wasSelected) return;
      const target = e.target as Element;
      if (target.matches('[data-card] > button[aria-hidden]')) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    const el = root.current;
    document.addEventListener('pointerdown', down, true);
    el?.addEventListener('click', click, true);
    return () => {
      document.removeEventListener('pointerdown', down, true);
      el?.removeEventListener('click', click, true);
      select([]);
    };
  }, [root]);
}

/** How near (px, up or down) the pointer has to be to a seam for its + to show. */
const NEAR_SEAM = 32;

/**
 * Marks the seam nearest a mouse pointer over the flow (`data-near`), so only its +
 * shows. Written to the DOM from the pointer's events, at most once a frame, never
 * through React state: moving the pointer renders nothing. Touch screens show every
 * + (CSS, pointer-coarse); the keyboard reaches each by focus.
 */
function useNearestSeam(root: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    let frame = 0;
    let y: number | null = null;
    let near: Element | null = null;
    const mark = (next: Element | null) => {
      if (next === near) return;
      near?.removeAttribute('data-near');
      next?.setAttribute('data-near', '');
      near = next;
    };
    const update = () => {
      frame = 0;
      let best: Element | null = null;
      let distance = NEAR_SEAM;
      if (y !== null)
        for (const seam of el.querySelectorAll('[data-seam]')) {
          const r = seam.getBoundingClientRect();
          const d = Math.abs(r.top + r.height / 2 - y);
          if (d < distance) [best, distance] = [seam, d];
        }
      mark(best);
    };
    const schedule = () => {
      frame ||= requestAnimationFrame(update);
    };
    const move = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      // Only over the flow (its rows, and the seams hanging off them).
      y = (e.target as Element).closest('[data-flow]') ? e.clientY : null;
      schedule();
    };
    const leave = () => {
      y = null;
      schedule();
    };
    el.addEventListener('pointermove', move, { passive: true });
    el.addEventListener('pointerleave', leave);
    // Scrolling moves the rows under a pointer that stays put.
    window.addEventListener('scroll', schedule, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerleave', leave);
      window.removeEventListener('scroll', schedule);
      mark(null);
    };
  }, [root]);
}

/**
 * Asks before leaving the page (a reload, closing the tab) with anything unsaved:
 * edits not yet saved, or text typed into a field that hasn't closed (fields
 * commit when they close, and unloading the page closes nothing). Decided when
 * leaving, from the store and the fields themselves (an uncontrolled field's
 * value against its defaultValue), so nothing needs reporting as it's typed.
 */
function useWarnBeforeLeaving(
  store: DraftStore,
  root: RefObject<HTMLElement | null>,
  /** Drafts that didn't make it (refused), waiting: unsaved too. */
  unsentCount: RefObject<number>
) {
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      const typing = [...(root.current?.querySelectorAll('textarea') ?? [])].some(
        (t) => t.value !== t.defaultValue
      );
      if (store.getState().status !== 'saved' || typing || unsentCount.current) e.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [store, root, unsentCount]);
}

/**
 * The toast saying how saving is going: Saving…, then Saved, which goes by itself;
 * or what went wrong, which stays until it's put right or dismissed, with the way on
 * (Retry, or out once the playlist's gone). One toast, updated in place.
 */
const SAVE_TOAST = 'playlist-save';

function useSaveToast({
  state,
  refreshing,
  exit,
  onRetry,
}: {
  state: DraftState;
  /** Saved, and the server's render of it is on its way. */
  refreshing: boolean;
  /** Where to go once it's gone (archived or deleted elsewhere). */
  exit?: { href: string; label: string } | false;
  onRetry: () => void;
}) {
  const router = useRouter();
  const kind =
    state.status === 'gone' || state.status === 'error'
      ? state.status
      : state.status === 'saving' || refreshing
        ? 'saving'
        : // Refused, though nothing's left unsaved: say why until the next edit.
          state.refused
          ? 'refused'
          : 'saved';
  const message =
    kind === 'gone' && state.gone
      ? `${GONE_MESSAGE[state.gone]}: edits here can’t be saved.`
      : kind === 'error'
        ? state.error?.kind === 'signed-out'
          ? 'Signed out: sign in to save'
          : 'Couldn’t save'
        : kind === 'refused'
          ? (state.refused?.error.detail ?? 'That edit was refused')
          : '';
  // Saved says so only after a save: not as the editor opens.
  const saved = useRef(false);

  const show = useEffectEvent(() => {
    // An update merges into the toast it replaces: clear the last one's action.
    const options = { id: SAVE_TOAST, toasterId: TOASTER_ID, action: undefined };
    const stays = { ...options, duration: Infinity };
    switch (kind) {
      case 'saving':
        // A refresh with no save behind it isn't saving: the editor mounts in the
        // render that ends the navigation opening it, where usePendingNavigation's
        // `from` is the editor's own URL, so it reads as `refreshing`.
        if (state.status !== 'saving' && !saved.current) return;
        saved.current = true;
        toast.loading('Saving…', stays);
        return;
      case 'saved':
        if (saved.current) toast.success('Saved', { ...options, duration: 2000 });
        return;
      case 'refused':
        toast.error(message, stays);
        return;
      case 'error':
        toast.error(message, { ...stays, action: { label: 'Retry', onClick: onRetry } });
        return;
      case 'gone':
        // The gone toast an edit refused for it would show: say it once, not twice.
        toast.dismiss(SAVE_TOAST);
        toast.error(message, {
          ...stays,
          id: GONE_TOAST,
          ...(exit && { action: { label: exit.label, onClick: () => router.push(exit.href) } }),
        });
    }
  });
  useEffect(() => show(), [kind, message]);
  // Closed, it has nothing more to say: what wasn't saved, onClosed says.
  useEffect(() => () => void toast.dismiss(SAVE_TOAST), []);
}

/** The title, as an input that looks like it. Saves on Enter or blur; Escape reverts. */
function TitleInput({
  name,
  onSave,
  openFieldsRef,
  autoFocus = false,
}: {
  /** Opened from the title's pencil: focused, the caret at the end. */
  autoFocus?: boolean;
  name: string;
  onSave: (name: string) => void;
  /** The editor's open fields: a name typed but not yet saved is handed over when it closes. */
  openFieldsRef: RefObject<Set<() => void>>;
}) {
  const field = useRef<HTMLTextAreaElement>(null);
  const save = useEffectEvent(onSave);
  // The name the field last showed as saved. A new one (yours, saved; or someone
  // else's, from a conflict's refetch) replaces what it shows, unless you're
  // typing in it: then what you've typed stays, to be saved as usual.
  const shown = useRef(name);
  useEffect(() => {
    const t = field.current;
    if (!t) return;
    const typing = document.activeElement === t && t.value !== shown.current;
    if (!typing) t.value = name;
    shown.current = name;
  }, [name]);
  // Opened from the title's pencil: the caret at the end of the name, as a prose
  // field's is. Once, on mount.
  useEffect(() => {
    const t = field.current;
    if (autoFocus && t) t.setSelectionRange(t.value.length, t.value.length);
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- on mount
  }, []);
  useEffect(() => {
    // The element, kept (React clears the ref before the editor's cleanup runs).
    const t = field.current;
    const open = openFieldsRef.current;
    if (!t) return;
    const handOver = () => {
      if (t.value !== shown.current) save(t.value.replace(/\s+/g, ' '));
    };
    open.add(handOver);
    return () => void open.delete(handOver);
  }, [openFieldsRef]);
  return (
    // A one-row textarea that grows, so a long name wraps like the heading does.
    // Enter saves (a name is one line); Escape reverts. It's wider than its box by
    // the -mx-1 it hangs out: the header sizes to the text, and at w-full the last
    // letter wrapped.
    <textarea
      ref={field}
      autoFocus={autoFocus}
      defaultValue={name}
      aria-label="Playlist name"
      maxLength={PLAYLIST_NAME_MAX}
      rows={1}
      onBlur={(e) => onSave(e.currentTarget.value.replace(/\s+/g, ' '))}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          e.currentTarget.blur();
        }
        if (e.key === 'Escape') {
          e.currentTarget.value = name;
          e.currentTarget.blur();
        }
      }}
      className="
        -mx-1 block field-sizing-content w-[calc(100%+0.5rem)] resize-none overflow-hidden
        rounded-md bg-transparent px-1 text-balance outline-none hover:bg-text-primary/4
        focus:bg-text-primary/4 focus:ring-1 focus:ring-accent
      "
    />
  );
}

/** A ⋯ menu for the editor, faded until its block is hovered (always on touch). */
function EditMenu({
  label,
  className,
  trigger,
  children,
}: {
  label: string;
  className?: string;
  /** What the trigger shows: ⋯ unless given (a segment's says "Segment"). */
  trigger?: ReactNode;
  children: ReactNode;
}) {
  return (
    <MenuRoot>
      <MenuTrigger
        aria-label={label}
        // Where focus goes back to after adding below its row (Add Tracks).
        data-edit-menu=""
        className={cn(
          `
            inline-flex size-8 items-center justify-center rounded-md text-text-muted opacity-0
            transition-opacity group-focus-within/row:opacity-100 group-hover/row:opacity-100
            hover:bg-surface-hover hover:text-text-primary focus-visible:opacity-100
            data-popup-open:opacity-100 pointer-coarse:opacity-100
          `,
          className
        )}
      >
        {trigger ?? <EllipsisVerticalIcon className="size-4" aria-hidden />}
      </MenuTrigger>
      <MenuContent align="end">{children}</MenuContent>
    </MenuRoot>
  );
}

type Moves = { up: PlaylistOp | null; down: PlaylistOp | null; ownGroup: PlaylistOp | null };

/** A group's own menu, at its box's corner: move it, give it an intro, remove it. */
function BoxMenu({
  hasIntro,
  moves,
  onEdit,
  onIntro,
  onRemove,
}: {
  /** Whether it has an intro yet. */
  hasIntro: boolean;
  moves: () => Pick<Moves, 'up' | 'down'>;
  onEdit: (op: PlaylistOp | null) => void;
  onIntro: () => void;
  onRemove: () => void;
}) {
  return (
    <EditMenu
      label="Edit segment"
      // A tab on the box's top border, labelled, so it reads as the group's own and
      // not as a second ⋯ over its first card's (both show at once on touch screens).
      className={cn(
        `
          h-5 w-auto gap-0.5 rounded-full bg-surface pr-1 pl-2 text-[11px] font-medium
          ring-1 ring-text-primary/20 group-focus-within/box:opacity-100
          group-hover/box:opacity-100 data-popup-open:opacity-100
        `,
        // On touch screens, with its + Segment Note, on the group last tapped.
        TOUCH_SELECTED_BOX
      )}
      trigger={
        <>
          Segment
          <EllipsisIcon className="size-3.5" aria-hidden />
        </>
      }
    >
      {!hasIntro && (
        <MenuItem icon={TextIcon} onClick={onIntro}>
          Add Segment Note
        </MenuItem>
      )}
      <MoveItems moves={moves} onEdit={onEdit} noun="Segment" />
      <MenuSeparator />
      <MenuItem icon={Trash2Icon} onClick={onRemove}>
        Remove Segment and Tracks
      </MenuItem>
    </EditMenu>
  );
}

/**
 * Move Up, Move Down and (when it's offered) Move to Its Own Segment, as "Move
 * <noun> Up" when given a noun: rendered (and worked out) only while the menu is open.
 */
function MoveItems({
  moves,
  onEdit,
  noun,
}: {
  moves: () => Pick<Moves, 'up' | 'down'> & Partial<Pick<Moves, 'ownGroup'>>;
  onEdit: (op: PlaylistOp | null) => void;
  noun?: string;
}) {
  const { up, down, ownGroup } = moves();
  const move = noun ? `Move ${noun}` : 'Move';
  return (
    <>
      <MenuItem icon={ArrowUpIcon} onClick={() => onEdit(up)} disabled={!up}>
        {move} Up
      </MenuItem>
      <MenuItem icon={ArrowDownIcon} onClick={() => onEdit(down)} disabled={!down}>
        {move} Down
      </MenuItem>
      {ownGroup && (
        <MenuItem icon={GroupIcon} onClick={() => onEdit(ownGroup)}>
          Move to Its Own Segment
        </MenuItem>
      )}
    </>
  );
}

function CellMenu({
  row,
  groups,
  hasNote,
  onNote,
  onAddTracksBelow,
  onEdit,
  moves,
  moveToGroup,
  groupName,
  onRemove,
  ranges,
}: {
  ranges?: RangeActions;
  row: PlaylistTrackGroupRow;
  groups: { id: string }[];
  hasNote: boolean;
  onNote: () => void;
  onAddTracksBelow: () => void;
  onEdit: (op: PlaylistOp | null) => void;
  moves: () => Moves;
  moveToGroup: (segmentId: string) => PlaylistOp;
  groupName: (segmentId: string) => string;
  onRemove: () => void;
}) {
  return (
    <EditMenu label={`Edit ${row.kind === 'track' ? (row.trackTitle ?? 'track') : 'track'}`}>
      <MenuItem icon={PencilIcon} onClick={onNote}>
        {hasNote ? 'Edit Track Note' : 'Add Track Note'}
      </MenuItem>
      <MenuItem icon={ListMusicIcon} onClick={onAddTracksBelow}>
        Add Tracks Below
      </MenuItem>
      {ranges && <RangeItems {...ranges} />}
      <MenuSeparator />
      <MoveItems moves={moves} onEdit={onEdit} />
      {groups.length > 0 && (
        <MenuSubmenuRoot>
          <MenuSubmenuTrigger icon={GroupIcon}>Move to Segment</MenuSubmenuTrigger>
          <MenuContent>
            {groups.map((s) => (
              <MenuItem
                key={s.id}

                onClick={() => onEdit(moveToGroup(s.id))}
              >
                <span className="truncate">{groupName(s.id)}</span>
              </MenuItem>
            ))}
          </MenuContent>
        </MenuSubmenuRoot>
      )}
      <MenuSeparator />
      <MenuItem icon={Trash2Icon} onClick={onRemove}>
        Remove
      </MenuItem>
    </EditMenu>
  );
}

/** A track card's range actions (docs/playlist-ranges.md), for its Edit menu. */
type RangeActions = {
  trackId: string;
  /** How it meets the next clip of the same track in its segment, if one follows. */
  join?: Join['kind'];
  /** Splits it at `ms` into the file. */
  onSplit: (ms: number) => void;
  onJoin: () => void;
};

/**
 * Split Here, while the track plays (at the playhead: chapters made as you
 * listen), and Join with Next, where the next clip of the same track meets it
 * or leaves a gap (a chapter's seam, or a skip). Trimming is the scrubber's.
 */
function RangeItems({ trackId, join, onSplit, onJoin }: RangeActions) {
  const playing = useQueue((q) => q.current?.item.trackId === trackId);
  const joins = join === 'seam' || join === 'skip';
  if (!playing && !joins) return null;
  return (
    <>
      <MenuSeparator />
      {playing && (
        <MenuItem
          icon={SplitIcon}
          onClick={() => onSplit(Math.round(readPlayback().currentTime * 1000))}
        >
          Split Here
        </MenuItem>
      )}
      {joins && (
        <MenuItem icon={MergeIcon} onClick={onJoin}>
          Join with Next
        </MenuItem>
      )}
    </>
  );
}

/**
 * A seam's + (flow.ts), on the rail, its menu (text or tracks inserted there), and
 * the guide line it draws across the flow while hovered, focused or open. One stop
 * per seam for the keyboard, named for where it inserts.
 *
 * Hidden on desktop but for the seam nearest the pointer (`useNearestSeam` marks it
 * `data-near`) and full on its own hover, focus, or while open; faint everywhere on
 * touch screens, which have no hover.
 *
 * A seam between rows opens a single row of items along its line, so it covers no
 * more than the seam does. A group's end offers both of its places, in the group
 * or below it, and the item highlighted moves the line to where it would land
 * (inside the box, or under it), so you see where before you choose.
 */
function SeamMenu({
  seam,
  onInsert,
}: {
  seam: Seam;
  onInsert: (what: 'text' | 'tracks', below: boolean) => void;
}) {
  // Which place the highlighted item would insert at (a group's end): ephemeral.
  const [preview, setPreview] = useState<'into' | 'below' | null>(null);
  const end = seam.place === 'end';
  const item = (what: 'text' | 'tracks', below: boolean, label: string) => (
    <MenuItem
      icon={what === 'text' ? TextIcon : ListMusicIcon}
      onClick={() => onInsert(what, below)}
      onFocus={() => end && setPreview(below ? 'below' : 'into')}
      onMouseEnter={() => end && setPreview(below ? 'below' : 'into')}
      className={SEAM_ITEM}
    >
      {label}
    </MenuItem>
  );
  return (
    <MenuRoot
      orientation={end ? 'vertical' : 'horizontal'}
      onOpenChange={(open) => !open && setPreview(null)}
    >
      <MenuTrigger
        aria-label={seamLabel(seam)}
        // Where focus goes back to when what it opened closes (Add Tracks).
        data-seam={seam.after}
        className="
          peer group/seam pointer-events-auto absolute top-0 left-rail-center flex size-6
          -translate-1/2 items-center justify-center rounded-full opacity-0 transition-opacity
          outline-none hover:opacity-100 focus-visible:opacity-100 data-near:opacity-70
          data-popup-open:opacity-100 pointer-coarse:opacity-50
        "
      >
        <span
          className="
            flex size-[18px] items-center justify-center rounded-full bg-surface
            text-text-secondary ring-1 ring-text-primary/30 transition-colors
            group-hover/seam:bg-accent group-hover/seam:text-surface group-hover/seam:ring-accent
            group-focus-visible/seam:bg-accent group-focus-visible/seam:text-surface
            group-focus-visible/seam:ring-2 group-focus-visible/seam:ring-accent
            group-data-popup-open/seam:bg-accent group-data-popup-open/seam:text-surface
            group-data-popup-open/seam:ring-accent
          "
        >
          <PlusIcon className="size-3" strokeWidth={2.5} aria-hidden />
        </span>
      </MenuTrigger>
      <span
        aria-hidden
        className={cn(
          `
            pointer-events-none absolute h-0.5 -translate-y-1/2 rounded-full bg-accent/70
            opacity-0 transition-[opacity,top,left,right] peer-hover:opacity-100
            peer-focus-visible:opacity-100 peer-data-popup-open:opacity-100
          `,
          // Into the group: inside its box, above the edge; below it: under the box,
          // as wide as the flow; anywhere else (or not yet chosen): on the seam.
          preview === 'into'
            ? 'top-[-8px] right-3 left-[calc(var(--spacing-rail)+0.75rem)]'
            : cn(
                'right-0 left-[calc(var(--spacing-rail-center)+var(--spacing-seam))]',
                preview === 'below' ? 'top-[6px]' : 'top-0'
              )
        )}
      />
      {end ? (
        // Below the +, down the left: the line stays in view to its right.
        <MenuContent side="right" align="start" className="p-0.5">
          {item('text', false, 'Add Text to Segment')}
          {item('text', true, 'Add Text Below Segment')}
          <MenuSeparator className="my-0.5" />
          {item('tracks', false, 'Add Tracks to Segment')}
          {item('tracks', true, 'Add Tracks Below Segment')}
        </MenuContent>
      ) : (
        // A row as short as the gap between blocks allows: it covers their padding,
        // not their text.
        <MenuContent side="right" align="center" className="flex min-w-0 gap-0.5 p-0.5">
          {item('text', false, 'Add Text Here')}
          {item('tracks', false, 'Add Tracks Here')}
        </MenuContent>
      )}
    </MenuRoot>
  );
}

/** A seam menu's item: one line tall at every width (a menu's are roomier on touch). */
const SEAM_ITEM = 'py-1 text-sm leading-5 whitespace-nowrap sm:py-1';

/**
 * One of the Add rows at the end: laid out as a card's line, its icon where a play
 * button is, and as tall as Add Tracks' search field, so opening it moves nothing.
 * Focus shows as the field's does, on any focus, not just the keyboard's: focus comes
 * back here after a track is added with a click, and a click on the row itself
 * replaces it with its field, so the ring never lingers.
 */
function AddRow({
  icon: Icon,
  onClick,
  children,
  ...data
}: {
  icon: LucideIcon;
  onClick: () => void;
  children: ReactNode;
  [data: `data-${string}`]: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      {...data}
      className="
        flex w-full items-center gap-card-gap rounded-xl border border-dashed
        border-text-primary/15 py-card-y pr-1.5 pl-card-x text-[15px] text-text-muted
        transition-colors hover:border-text-primary/30 hover:bg-text-primary/3
        hover:text-text-primary focus:border-solid focus:border-accent/60 focus:text-text-primary
        focus:outline-none
      "
    >
      <span className="flex h-7 w-play-button shrink-0 items-center justify-center">
        <Icon className="size-4" aria-hidden />
      </span>
      {children}
    </button>
  );
}
