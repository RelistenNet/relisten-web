import { Link } from '@timber-js/app/client';
import { myPlaylistsHref } from '@/lib/searchParams/publicPlaylistsSearchParams';
import PageHeader, { type StatItem } from '@/ui/base/PageHeader';
import type { Crumb } from '@/ui/base/crumbs';
import { href } from '@timber-js/app/routes';
import {
  Fragment,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
  ViewTransition,
} from 'react';
import { ChevronDownIcon } from 'lucide-react';
import cn from '@/lib/cn';
import GuideProse, { type RenderSeek } from '@/lib/guideMarkdown/GuideProse';
import { estimatedLines } from '@/lib/guideMarkdown/plain';
import type { GuideBlock } from '@/lib/guideMarkdown/types';
import { durationToHHMMSS, numberFormat } from '@/lib/utils';
import { ShowQueueActions } from '@/player/QueueButtons';
import { SongQueueProvider } from '@/player/SongQueue';
import PlaylistLinkStart from './PlaylistLinkStart';
import { songRowItem } from '@/player/queue/items';
import { formatShowDate } from '@/ui/shows/stats';
import { playlistBlocks, type PlaylistTrackGroupRow } from './blocks';
import type { DragSource } from './dragOps';
import {
  type Box,
  type FlowGroup,
  type FlowOptions,
  type FlowRow,
  flowRows,
  type GapAt,
  type ProseOwner,
  type RailCell,
  type Seam,
} from './flow';
import PlaylistCover from './PlaylistCover';
import type { PlaylistView } from './rows';
import SeekLink from './SeekLink';
import TrackCardPlayer from './TrackCardPlayer';
import EntryProgress, { type TrimRange } from '@/player/EntryProgress';
import TrackLoadDot from '@/player/TrackLoadDot';
import TextToggle, { FullTextScope } from './TextToggle';
import { AddPill, EditPencil } from './EditLinks';
import { type EditFocus, focusParam } from './editFocus';
import { isTrackRow, playedLength, type PlaylistOtherRow, type PlaylistTrackRow } from './spec';

// A playlist, read like a post: a byline and lede, then the author's writing
// with the tracks embedded in it as cards. The same layout for a published
// playlist, a listener's own, and the editor (PlaylistEditor), which passes slots
// for its controls; the read pages pass none. The flow is one column of rows
// (flow.ts), each a rail cell and a content cell, so the rail can't break.
// Descriptions are the guide Markdown subset, sanitized on the server
// (src/lib/guideMarkdown); their timestamps play. No server imports and no
// hooks: it renders on either side.

/** The editor's controls. Each is optional; the read pages pass none. */
export type ArticleSlots = {
  /** In place of the title's text (an input). */
  title?: ReactNode;
  /** In place of a prose block's text, while it's being edited; undefined otherwise. */
  prose?: (owner: ProseOwner) => ReactNode | undefined;
  /** Whether a prose block's text is waiting on the server's render of it. */
  prosePending?: (owner: ProseOwner) => boolean;
  /**
   * False while saving has failed: a track just added (a pending row) isn't on its
   * way, so it doesn't say it is (the toolbar says why, with Retry).
   */
  saving?: boolean;
  /** Opens a prose block for editing: a click on it (not on a link in it), or Enter. */
  editProse?: (owner: ProseOwner) => void;
  /**
   * A card's menu, in the read view's ⋯ place (so nothing moves): the editor's
   * Edit menu instead of the queue menu.
   */
  cellMenu?: (row: PlaylistTrackGroupRow) => ReactNode;
  /** Makes a track card's scrubber its trim control: saves the range its handles or times set. */
  onTrim?: (row: PlaylistTrackRow, range: TrimRange) => void;
  /** A track's checkbox, for acting on several at once: in place of its dot on the rail. */
  select?: (row: PlaylistTrackGroupRow) => ReactNode;
  /**
   * A seam's control (the + on the rail): inserting text or tracks there. Drawn over
   * the seam's line, so it takes no room.
   */
  seam?: (seam: Seam) => ReactNode;
  /** Opens the composer at a segment's end, into it (its + Segment Text). */
  segmentText?: (at: { segmentId: string; after: string }) => void;
  /** A section's or group's menu, a tab on its box's top border. */
  boxMenu?: (group: { segmentId: string; tone: 'section' | 'group' }) => ReactNode;
  /**
   * What dragging a row or box moves, and what the drag image says (the editor's
   * drag wiring reads it from `data-drag`); undefined for what doesn't drag.
   */
  drag?: (target: FlowRow | FlowGroup) => DragSpec | undefined;
  /**
   * At each gap between blocks (and before the first, and past the last): what the
   * editor puts there (the Add rows at the end, or what's being added in place).
   */
  gap?: (at: GapAt) => ReactNode;
  /** Beside the play actions (save status, undo, Done). */
  toolbar?: ReactNode;
  /** The editor's state the flow lays out: where the composer is, a new intro. */
  flow?: Omit<FlowOptions, 'editing'>;
};

/**
 * The owner's read view: the editor's URL, opening on a block (a pencil on each).
 * Never on a public page, Preview as Public, or an archived playlist.
 */
export type EditHref = (focus: EditFocus) => string;

/** A drag's source and its image's label, as a row's or box's `data-drag`. */
export type DragSpec = { source: DragSource; label: string };

/** "27 min", "1 hr 12 min". */
export function readableDuration(seconds: number) {
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  return `${hours} hr${minutes % 60 ? ` ${minutes % 60} min` : ''}`;
}

/** The trail to a published playlist: the list they're all in. */
export const PUBLIC_PLAYLISTS_CRUMBS: Crumb[] = [
  { label: 'All Playlists', href: href('/playlists') },
];
/** The trail to the creator's own: through the playlists listing, filtered to them. */
export const OWN_PLAYLISTS_CRUMBS: Crumb[] = [
  ...PUBLIC_PLAYLISTS_CRUMBS,
  { label: 'My Playlists', href: myPlaylistsHref() },
];

export default function PlaylistArticle({
  view,
  byline = [],
  actions,
  slots,
  publicPlaylistId,
  crumbs,
  editHref,
  href: pageHref,
}: {
  view: PlaylistView;
  /** The byline's leading items ("By alice", a link back, "Published"). */
  byline?: ReactNode[];
  /** At the right of the play row, the main one first (Edit, Done, Follow). */
  actions?: ReactNode;
  slots?: ArticleSlots;
  /** Set while it's published, outside the editor: plays started here are credited to the playlist. */
  publicPlaylistId?: string;
  /** Above the title: the lists the playlist is in ("All Playlists › My Playlists ›"). */
  crumbs?: Crumb[];
  /** The owner's own (unarchived) read view: a pencil on each block of text. */
  editHref?: EditHref;
  /**
   * The playlist's page, for the player to link back to: its id (its creator's,
   * which goes to the public page while it's published) unless the public page
   * gives its share code.
   */
  href?: string;
}) {
  const edit = slots ? undefined : editHref;
  // Nothing to put a pencil on: Add Description, quietly, in the byline.
  const addDescription = edit && !view.description?.length && (
    <AddDescriptionLink key="add-description" href={edit({ kind: 'playlist' })} />
  );
  // A track's play button queues the playlist's tracks, in order.
  const items = view.rows.flatMap((r) => (isTrackRow(r) ? (songRowItem(r) ?? []) : []));
  const unavailable = view.rows.filter((r) => r.kind === 'unavailable' && !r.pending).length;
  // The same blocks for readers and the editor (which outlines its groups over
  // them), so opening the editor moves nothing.
  const blocks = playlistBlocks(view.rows, { keepEmpty: !!slots });
  const groups = flowRows(blocks, { editing: !!slots, ...slots?.flow });
  // Each animated row is captured by every transition: past this many, edits and
  // the page ↔ editor morph cost more than a frame, so long playlists don't animate.
  const animate = view.rows.length <= MAX_ANIMATED_ROWS;

  const stats: StatItem[] = [{ label: 'Tracks', value: numberFormat.format(view.trackCount) }];
  if (view.duration > 0) stats.push({ label: 'Length', value: readableDuration(view.duration) });
  if (unavailable > 0) {
    stats.push({ label: 'Unavailable', value: numberFormat.format(unavailable) });
  }
  const phoneStats = [
    `${numberFormat.format(view.trackCount)} ${view.trackCount === 1 ? 'track' : 'tracks'}`,
    view.duration > 0 && readableDuration(view.duration),
    unavailable > 0 && `${numberFormat.format(unavailable)} unavailable`,
  ].filter(Boolean);

  return (
    // The whole article shares the queue: a timestamp in any prose plays from it.
    <SongQueueProvider
      label={view.name}
      items={items}
      playlistId={publicPlaylistId}
      crossfade={view.crossfade}
      playlist={view.playlistId}
      href={pageHref ?? href('/playlists/[playlist]', { playlist: view.playlistId })}
    >
      {/* A link into the playlist (?entry=&t=) plays from there; not in the editor. */}
      {!slots && <PlaylistLinkStart />}
      {/* Full text or ?text=compact, read on the client: switching renders nothing on the server. */}
      <FullTextScope>
        {/* The detail pages' full width, so nothing moves sideways between the listing and a
            playlist; the writing keeps its own measure. */}
        <article className="detail-page flex flex-col gap-6">
          <div>
            <PageHeader
              crumbs={crumbs}
              cover={<PlaylistCover artist={view.mainArtist} />}
              title={
                slots?.title ??
                (edit ? (
                  // A box for the pencil to hang off, just left of the first line.
                  <span className="group/edit relative block">
                    <EditPencil
                      href={edit({ kind: 'title' })}
                      focus={focusParam({ kind: 'title' })}
                      label="Edit Title"
                      // In the gap between the cover and the title.
                      className="w-5"
                    />
                    {view.name}
                  </span>
                ) : (
                  view.name
                ))
              }
              meta={[
                <span key="byline" className="[&_a]:text-text-muted [&_a:hover]:text-accent">
                  {[...byline, addDescription].filter(Boolean).map((item, i, all) => (
                    // Each item keeps the dot after it: a long byline wraps
                    // between items, never starting a line with a dot.
                    <span key={i}>
                      <span className="whitespace-nowrap">
                        {item}
                        {i < all.length - 1 && <span aria-hidden> ·</span>}
                      </span>
                      {i < all.length - 1 && ' '}
                    </span>
                  ))}
                  {/* On phones, the stats as a line of their own (the header hides its grid there). */}
                  <span className="block sm:hidden">{phoneStats.join(' · ')}</span>
                </span>,
              ]}
              stats={stats}
              statsHiddenOnPhones
            >
              <Prose
                owner={{ kind: 'playlist' }}
                blocks={view.description}
                slots={slots}
                editHref={edit}
                pencil={DESCRIPTION_PENCIL}
                className="-mt-1 max-w-measure text-text-secondary"
              />
            </PageHeader>
          </div>

          <div className="flex flex-col gap-6">
            {/* Playing on the left; the page's own actions (Edit, Follow) at the right. The
                left group's me-auto, not the actions' ms-auto: wrapped to a line of their own,
                the actions start at the left edge. Its bottom padding clears the editor's +
                on the first seam, which hangs above the flow (on the rail, under the actions
                once they wrap); in both views, so opening the editor moves nothing. */}
            <div
              className={cn(
                'flex flex-wrap items-center gap-2 pb-2',
                // A phone's read view: Play across the top; under it the icons, and the
                // page's actions at the right.
                !slots && 'max-sm:gap-x-1 max-sm:gap-y-3'
              )}
            >
              {/* The read view's are all icons beside Play, a step apart; the editor's tools are pills. */}
              <div
                className={cn(
                  'me-auto flex flex-wrap items-center',
                  slots ? 'gap-2' : 'gap-1 max-sm:contents'
                )}
              >
                {items.length > 0 && <ShowQueueActions playlist />}
                {slots?.toolbar}
                {!slots && hasLongProse(view) && <TextToggle />}
              </div>
              {actions && (
                <div
                  className={cn('flex flex-wrap items-center gap-2', !slots && 'max-sm:ms-auto')}
                >
                  {actions}
                </div>
              )}
            </div>
            {blocks.length === 0 && !slots ? (
              <p className="text-text-muted">Nothing here yet.</p>
            ) : (
              // Rows sit flush (spacing is rows too). Each row's rail cell is the first
              // column; from md up it hangs in the margin, so content lines up with the header.
              <div data-flow="" className="flex flex-col md:-ml-rail">
                {groups.map((group) =>
                  group.segmentId && group.tone ? (
                    // A section's or group's rows together: its segment drags as one,
                    // by its label.
                    <div
                      key={group.key}
                      data-drag={dragAttr(slots?.drag?.(group))}
                      data-box=""
                      className="group/box relative flex flex-col"
                    >
                      {(slots?.boxMenu || group.addSegmentNote) && (
                        // Tabs on the box's top border (over the space above and the box's
                        // padding: they take no room), in from the corner, clear of the first
                        // card's ⋯ below them: + Segment Note (none yet), and its menu.
                        <div className="absolute -top-2.5 right-12 z-15 flex items-center gap-1.5">
                          <SegmentNotePill
                            segmentId={group.segmentId}
                            name={group.addSegmentNote}
                            slots={slots}
                            editHref={edit}
                          />
                          {slots?.boxMenu?.({ segmentId: group.segmentId, tone: group.tone })}
                        </div>
                      )}
                      {group.rows.map((row) => (
                        <Row
                          key={row.key}
                          row={row}
                          slots={slots}
                          editHref={edit}
                          animate={animate}
                        />
                      ))}
                      <SegmentTextPill
                        segmentId={group.segmentId}
                        at={group.addSegmentText}
                        slots={slots}
                        editHref={edit}
                      />
                    </div>
                  ) : (
                    <Fragment key={group.key}>
                      {group.rows.map((row) => (
                        <Row
                          key={row.key}
                          row={row}
                          slots={slots}
                          editHref={edit}
                          animate={animate}
                        />
                      ))}
                    </Fragment>
                  )
                )}
              </div>
            )}
          </div>
        </article>
      </FullTextScope>
    </SongQueueProvider>
  );
}

// --- Rows --------------------------------------------------------------------

/** The transition type of a move in the editor: its rows slide (Row). */
export const MOVE = 'playlist-move';

/** One row of the flow: its rail cell, then its content. */
/** Above this many rows, rows don't animate (measured: 308 rows cost 90–250ms a transition). */
export const MAX_ANIMATED_ROWS = 150;

export function Row({
  row,
  slots,
  editHref,
  animate,
}: {
  row: FlowRow;
  slots?: ArticleSlots;
  editHref?: EditHref;
  animate: boolean;
}) {
  // The editor: where a drop on this row lands (the drag wiring reads it), and the
  // indicator it draws while one's over it: over the row, so nothing moves.
  const drop = slots && row.drop ? JSON.stringify(row.drop) : undefined;
  const body = (
    <div className="group/row relative flex">
      {/* Not on a phone's read view, where it costs every row its width; the editor's
      checkboxes and + controls are on it. */}
      <Rail
        rail={row.rail}
        select={row.kind === 'track' ? slots?.select?.(row.row) : undefined}
        className={cn(!slots && 'max-sm:hidden')}
      />
      {/* A section's tint is its rows' content cells, stacked. A track's or text's
      cell is what dragging it moves. */}
      <div
        data-drag={dragAttr(slots?.drag?.(row))}
        data-drop={row.kind === 'space' ? undefined : drop}
        className={cn(
          // A row with a field open in it sits above the rows after it, so the field's
          // floating toolbar isn't drawn under the next row's text.
          'relative min-w-0 flex-1 has-[textarea]:z-30',
          row.box && boxCell(row.box),
          // Where a drop lands, drawn over the row (globals.css).
          drop && row.kind !== 'space' && 'drop-indicator'
        )}
      >
        <RowContent row={row} slots={slots} editHref={editHref} drop={drop} />
      </div>
      {row.seam && slots?.seam && (
        <SeamLine seam={row.seam} inSpace={row.kind === 'space'}>
          {slots.seam(row.seam)}
        </SeamLine>
      )}
    </div>
  );
  // Rows glide to their new places on a move (the editor's, typed MOVE: a drop, a
  // menu's move, a removal, an undo) and between the playlist's page and its editor
  // (a navigation), where each row is named, so it morphs from where it was on one
  // page to where it is on the other. Nothing else animates: text written, a save
  // coming back, the server's render all land at once (cross-faded, a row lost its
  // hover outline while it ran). globals.css has the timing.
  return animate && (row.kind === 'track' || row.kind === 'prose') ? (
    <ViewTransition
      name={transitionName(row.key)}
      share="playlist-move"
      update={{ [MOVE]: 'playlist-move', default: 'none' }}
      exit={{ [MOVE]: 'playlist-exit', default: 'none' }}
      default="none"
    >
      {body}
    </ViewTransition>
  ) : (
    body
  );
}

/** A row's view-transition name: its key, as a valid CSS identifier. */
const transitionName = (key: string) => `pl-${key.replace(/[^\w-]/g, '-')}`;

const dragAttr = (spec: DragSpec | undefined) => (spec ? JSON.stringify(spec) : undefined);

/**
 * Where a seam (flow.ts) is: a zero-height line over the rows (so it takes no
 * room) that the editor's control for it (its + on the rail, and the guide line it
 * draws across the flow) hangs from. Above the first row, it's in the space over
 * the flow; at a space, its middle; at an entry in a group, its bottom edge (at
 * the group's end, the box's edge).
 */
// The editor's overlays (seams, tabs, pills) sit at z-15: over a card's raised links
// (z-10), under the phone's sticky nav bar (z-20), which they'd otherwise cover on scroll.
function SeamLine({
  seam,
  inSpace,
  children,
}: {
  seam: Seam;
  inSpace: boolean;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        'pointer-events-none absolute inset-x-0 z-15 h-0',
        seam.place === 'start' ? '-top-3' : inSpace ? 'top-1/2' : 'top-full'
      )}
    >
      {children}
    </div>
  );
}

/** A box's rounded corners, for a row at this position in it (and what fills the row). */
function boxCorners({ position }: Box) {
  return cn(
    (position === 'first' || position === 'only') && 'rounded-t-2xl',
    (position === 'last' || position === 'only') && 'rounded-b-2xl'
  );
}

/**
 * One row's piece of a section's box. Not clipped (a field's floating toolbar
 * would be): what fills a box's row (a card's hover, a block's) takes the box's
 * corners itself (boxCorners).
 */
function boxCell(box: Box) {
  return cn('bg-text-primary/5', boxCorners(box));
}

function RowContent({
  row,
  slots,
  editHref,
  drop,
}: {
  row: FlowRow;
  slots?: ArticleSlots;
  editHref?: EditHref;
  drop?: string;
}) {
  switch (row.kind) {
    case 'space':
      return (
        <div aria-hidden style={{ height: row.height }} className="relative">
          {drop && (
            // A place to drop; with no height (before everything), it reaches up into
            // the space above.
            <div
              data-drop={drop}
              className={cn(
                'absolute inset-x-0',
                row.height ? 'inset-y-0' : '-top-5 h-5',
                'drop-indicator-between'
              )}
            />
          )}
        </div>
      );
    case 'gap':
      return (
        <div className="py-2">
          <Gap at={row.at} slots={slots} />
        </div>
      );
    case 'track':
      return isTrackRow(row.row) ? (
        <TrackCell
          row={row.row}
          box={row.box}
          slots={slots}
          editHref={editHref}
          addNote={row.addNote}
        />
      ) : (
        <UnavailableCell
          row={row.row}
          box={row.box}
          slots={slots}
          editHref={editHref}
          addNote={row.addNote}
        />
      );
    case 'prose':
      return (
        <Prose
          owner={row.owner}
          blocks={row.prose}
          slots={slots}
          editHref={editHref}
          className={cn(
            // The author's longer writing, between the tracks: it starts where their
            // titles do, so it reads as one column with them (on phones, where their
            // play buttons do); about 65 characters a line; a touch softer than the
            // titles, as commentary on them.
            `
              max-w-[calc(var(--spacing-measure)+var(--spacing-prose-indent))] pl-prose-indent
              text-text-primary/85
            `,
            // In a section's box: its tint and corners, and room inside it.
            // The box spans the row; the text inside keeps its measure.
            row.box && cn('max-w-none py-3 pr-4 *:max-w-measure', boxCorners(row.box)),
            !row.box && 'rounded-xl',
            // On phones, outside a box, the same margin on each side (a card's padding).
            !row.box && 'max-sm:pr-prose-indent',
            // A section's intro, at the top of its box: room above it, as the box's
            // last row has below.
            row.box && row.owner.kind === 'segment' && 'pt-3.5'
          )}
        />
      );
  }
}

// --- The rail -----------------------------------------------------------------
//
// One line down the left from the first track's dot to the last's. Each row draws
// its own stretch in its rail cell (full height between, from or to the dot at a
// track), so the line holds whatever the rows are and however tall.

/** A stretch of the rail's line (`--spacing-rail-line`). */
function RailLine({ className }: { className: string }) {
  return (
    <span
      className={cn(
        'pointer-events-none absolute left-rail-line w-px bg-text-primary/15',
        className
      )}
    />
  );
}

function Rail({
  rail,
  select,
  className,
}: {
  rail: RailCell;
  select?: ReactNode;
  className?: string;
}) {
  return (
    <div aria-hidden={!select} className={cn('relative w-rail shrink-0', className)}>
      {rail.dot ? (
        <>
          {rail.above && <RailLine className="top-0 h-dot-y" />}
          {rail.below && <RailLine className="top-dot-y bottom-0" />}
          {select ? (
            // The editor's checkbox, where the dot is: it takes no room.
            <span className="absolute top-dot-y left-rail-center z-10 -translate-1/2">
              {select}
            </span>
          ) : (
            // On the line, level with the play button. Filled while its track is the one playing.
            <span
              className="
                absolute top-dot-y left-rail-center size-2 -translate-1/2 rounded-full border
                border-text-primary/30 group-has-[[data-current-track]]/row:border-accent
                group-has-[[data-current-track]]/row:bg-accent
              "
            />
          )}
          {/* The branch, from the dot's edge (half its 8px past the line) to the card. */}
          <span className="absolute top-dot-y right-0 left-[calc(var(--spacing-rail-center)+4px)] h-px bg-text-primary/30" />
        </>
      ) : (
        (rail.above || rail.below) && <RailLine className="inset-y-0" />
      )}
    </div>
  );
}

/** The editor's composer (text or tracks being added there), or its Add rows at the end. */
function Gap({ at, slots }: { at: GapAt; slots?: ArticleSlots }) {
  return slots?.gap?.(at) ?? null;
}

/** A dashed frame for text being written in the flow: its text starts where the flow's writing does. */
export function ComposerFrame({ children }: { children: ReactNode }) {
  return (
    <div
      className="
        rounded-xl border border-dashed border-text-primary/15 py-2 pr-3
        pl-[calc(var(--spacing-prose-indent)-1px)]
      "
    >
      {children}
    </div>
  );
}

/** A timestamp in the prose: plays its entry from there. */
const renderSeek: RenderSeek = (seek, label, href) => (
  <SeekLink entryId={seek.entryId} seconds={seek.seconds} href={href}>
    {label}
  </SeekLink>
);

/**
 * What the author wrote, in the prose voice. The editor's slots can replace the
 * text (while it's being edited) and add a menu; with neither and no text,
 * nothing renders.
 */
export function Prose({
  owner,
  blocks,
  slots,
  editHref,
  pencil,
  className,
}: {
  owner: ProseOwner;
  blocks?: GuideBlock[];
  slots?: ArticleSlots;
  /** The owner's read view: a pencil that opens the editor on this block. */
  editHref?: EditHref;
  /** Where its pencil sits, if not just left of the text (the header's, in the page's gutter). */
  pencil?: string;
  className?: string;
}) {
  const editing = slots?.prose?.(owner);
  if (!editing && !blocks?.length) return null;
  const open = !editing && slots?.editProse ? () => slots.editProse?.(owner) : undefined;
  const pending = !editing && !!slots?.prosePending?.(owner);
  // The read view's long text, cut to its first lines until opened (globals.css).
  const clamp = !slots && isLongProse(blocks);
  return (
    <div
      className={cn(
        // One voice for everything the author wrote (description, sections, text,
        // track notes); metadata around it is smaller and muted.
        `
          group/prose group/edit text-[15px] leading-relaxed text-pretty wrap-anywhere
          text-text-primary
        `,
        // Editable, or being edited: raised above a card's play-anywhere button, so a
        // click on the text (or in its field) is the text's, not the card's.
        (open || editing) && 'relative z-10',
        // Editable: above a cell's play-anywhere overlay, and marked as text to click
        // into, all of it (the outline is the text's, below).
        open && 'z-10 cursor-text outline-none',
        className
      )}
      aria-busy={pending || undefined}
      {...(open && {
        tabIndex: 0,
        // A link or button inside (a timestamp, the menu) keeps its own click.
        onClick: (e: MouseEvent<HTMLDivElement>) => {
          if (!(e.target as HTMLElement).closest('a, button')) open();
        },
        onKeyDown: (e: KeyboardEvent<HTMLDivElement>) => {
          if (e.key === 'Enter' && e.target === e.currentTarget) {
            e.preventDefault();
            open();
          }
        },
      })}
    >
      {editing ?? (
        <EditBox
          href={editHref?.(owner)}
          focus={focusParam(owner)}
          label={PENCIL_LABEL[owner.kind]}
          className={pencil}
        >
          <ClampedProse clamp={clamp}>
            <GuideProse
              blocks={blocks ?? []}
              renderSeek={renderSeek}
              className={cn(
                // Editable: outlined around the text, where its field will open (the
                // block can be wider: a box's row). Drawn outside it, not padding or a
                // margin: hovering (or focusing) moves nothing.
                open &&
                  `
                rounded-lg outline-offset-[5px] group-hover/prose:outline
                group-hover/prose:outline-text-primary/15
                group-focus-visible/prose:outline-2 group-focus-visible/prose:outline-accent
              `,
                // Shown as written until the server renders it: the text dimmed, gently
                // pulsing (its blocks, not this: the outline would all but vanish with it).
                pending && '*:animate-pulse *:opacity-60 motion-reduce:*:animate-none',
                clamp && 'prose-clamp-body'
              )}
            />
          </ClampedProse>
        </EditBox>
      )}
    </div>
  );
}

/** A pencil's accessible name, by what it edits. */
const PENCIL_LABEL: Record<ProseOwner['kind'], string> = {
  playlist: 'Edit Description',
  segment: 'Edit Segment Note',
  text: 'Edit Text',
  note: 'Edit Track Note',
};

/**
 * The description's pencil in the page's gutter: from md up the
 * margin is wide; below it (a narrow window; touch screens have no pencils) it's
 * 16px, so the pencil's target reaches over the text's first letters a little
 * (its icon stays in the gutter).
 */
const DESCRIPTION_PENCIL = 'mr-1.5 max-md:-mr-2 max-md:justify-start';

/** The text's box, with its pencil hanging off it; just the text without one. */
function EditBox({
  href,
  focus,
  label,
  className,
  children,
}: {
  href?: string;
  focus: string;
  label: string;
  className?: string;
  children: ReactNode;
}) {
  if (!href) return children;
  return (
    <div className="relative">
      <EditPencil href={href} focus={focus} label={label} className={className ?? 'mr-2'} />
      {children}
    </div>
  );
}

/** Add Description, in the byline (where there's no description to put a pencil on). */
function AddDescriptionLink({ href }: { href: string }) {
  return (
    <Link href={href} scroll={false}>
      Add Description
    </Link>
  );
}

/** Whether any of the playlist's text may be cut on a compact page. */
const hasLongProse = (view: PlaylistView) =>
  isLongProse(view.description) ||
  view.rows.some((r) => isLongProse(r.prose) || isLongProse(r.segment?.prose));

/** About a phone's line, so text that runs long there is cut. */
const PHONE_LINE_CHARACTERS = 45;
/** Lines a compact page shows of a long block (as `.prose-clamp-body`'s max-height). */
const CLAMP_LINES = 2;

/** Whether prose may run past the compact page's lines (the browser decides for sure). */
const isLongProse = (blocks: GuideBlock[] | undefined) =>
  !!blocks && estimatedLines(blocks, PHONE_LINE_CHARACTERS) > CLAMP_LINES;

/**
 * Long text, compact: a closed `<details>` whose content still shows, cut to its
 * first lines, with Show More under it (globals.css, `.prose-clamp`). Opening it
 * shows the rest. A full-text page (the default) shows every one's.
 */
function ClampedProse({ clamp, children }: { clamp: boolean; children: ReactNode }) {
  if (!clamp) return children;
  return (
    // Raised over a card's play-anywhere overlay: a click on it is the text's.
    <details className="prose-clamp group/clamp relative z-10">
      <summary
        className="
          inline-flex w-fit cursor-pointer list-none items-center gap-0.5 text-xs
          font-medium text-text-muted transition-colors select-none hover:text-accent
          focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent
          in-data-full-text:hidden [&::-webkit-details-marker]:hidden
        "
      >
        <span className="group-open/clamp:hidden">Show More</span>
        <span className="hidden group-open/clamp:inline">Show Less</span>
        <ChevronDownIcon className="size-3.5 group-open/clamp:rotate-180" aria-hidden />
      </summary>
      {children}
    </details>
  );
}

/**
 * A card's shell, the track's or the unavailable one's: its border (transparent but
 * an unavailable one's, so content lines up either way), the theme's card padding
 * and gap (which the writing's indent and the rail's dot follow), rounded and
 * filled unless a section's box fills it, and outlined while a drag would group
 * with it.
 */
function Card({
  row,
  box,
  className,
  children,
}: {
  row: { id: string; segmentId: string };
  box: Box | null;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      data-row-id={row.id}
      data-segment-id={row.segmentId}
      data-card=""
      className={cn(
        `
          relative flex gap-card-gap border border-transparent py-card-y pr-1.5 pl-card-x
          in-drop-join:ring-2 in-drop-join:ring-accent in-drop-join:ring-inset
        `,
        box?.tone === 'section' ? boxCorners(box) : 'rounded-xl',
        className
      )}
    >
      {children}
    </div>
  );
}

/** A track's note, under its show line: as wide as the writing between cards. */
function Note({
  id,
  blocks,
  slots,
  editHref,
}: {
  id: string;
  blocks?: GuideBlock[];
  slots?: ArticleSlots;
  editHref?: EditHref;
}) {
  return (
    <Prose
      owner={{ kind: 'note', id }}
      blocks={blocks}
      slots={slots}
      editHref={editHref}
      className="mt-1 max-w-measure"
    />
  );
}

/**
 * One track: play, title, the show it's from, its note, and its length. A click
 * down to its scrubber plays it (PlayTrackRow), not one below; Play next / Add to
 * queue show on hover, and the menu always (the only place for them on touch screens).
 */
function TrackCell({
  row,
  box,
  slots,
  editHref,
  addNote,
}: {
  row: PlaylistTrackRow;
  box: Box | null;
  slots?: ArticleSlots;
  editHref?: EditHref;
  /** No note yet, alone in its segment: its + Track Note (the track's title, for its name). */
  addNote?: string;
}) {
  const name = `${row.trackTitle ?? 'Track'}, ${row.date}`;
  // The venue and its town, as one link to the venue's page.
  const venue = row.location ? `${row.venueName}, ${row.location}` : row.venueName;
  return (
    <Card
      row={row}
      box={box}
      className={cn(
        box?.tone !== 'section' && 'bg-text-primary/5 ring-1 ring-text-primary/6 ring-inset',
        `
          group/cell items-start transition-colors [anchor-scope:--entry-bar]
          hover:bg-text-primary/8 has-[[data-current-track]]:bg-accent/10
          pointer-coarse:data-selected:bg-text-primary/8 [&_a,&_button]:relative [&_a,&_button]:z-10
        `
      )}
    >
      <TrackCardPlayer
        // Only what the player reads, once per card (not the show's stats or the note).
        entry={{
          queueKey: row.queueKey,
          track: row.track,
          showId: row.showId,
          date: row.date,
          artistSlug: row.artistSlug,
          artistName: row.artistName,
          venueName: row.venueName,
          start: row.start,
          end: row.end,
        }}
        name={name}
        length={playedLength(row)}
        menu={slots?.cellMenu?.(row)}
      >
        <div data-titles="" className="flex min-w-0 flex-1 flex-col pt-0.5">
          <span className="flex min-w-0 items-center gap-2">
            <span className="truncate text-base leading-snug font-medium">
              {row.trackTitle ?? 'Untitled'}
            </span>
            <TrackLoadDot entryKey={row.queueKey} />
          </span>
          <span className="truncate text-sm text-text-muted">
            <Link href={row.href} className="text-text-muted hover:text-accent">
              {row.artistName} · {formatShowDate(row.date)}
            </Link>
            {row.venueName && (
              <>
                {' · '}
                {row.venueSlug ? (
                  <Link
                    href={href('/artists/[artistSlug]/venues/[venueSlug]', {
                      artistSlug: row.artistSlug,
                      venueSlug: row.venueSlug,
                    })}
                    className="text-text-muted hover:text-accent"
                  >
                    {venue}
                  </Link>
                ) : (
                  venue
                )}
              </>
            )}
            {!row.venueName && row.location && <> · {row.location}</>}
          </span>
          {/* The scrubber, right under the track it's for (in the editor, its trim control too). */}
          <EntryProgress
            queueKey={row.queueKey}
            title={row.trackTitle ?? 'track'}
            fallbackDuration={row.songDuration ?? undefined}
            start={row.start}
            end={row.end}
            onTrim={slots?.onTrim && ((range) => slots.onTrim?.(row, range))}
          />
          <Note id={row.id} blocks={row.prose} slots={slots} editHref={editHref} />
        </div>
      </TrackCardPlayer>
      <NotePill id={row.id} name={addNote} slots={slots} editHref={editHref} />
    </Card>
  );
}

/**
 * On touch screens (no hover), the editor's pills show on the card or group last
 * tapped (`data-selected`, which the editor writes to the DOM: useTouchSelection),
 * and nowhere else: hidden, they take no taps either.
 */
export const TOUCH_SELECTED_CELL = `
  pointer-coarse:pointer-events-none pointer-coarse:opacity-0
  pointer-coarse:group-data-selected/cell:pointer-events-auto
  pointer-coarse:group-data-selected/cell:opacity-100
`;
export const TOUCH_SELECTED_BOX = `
  pointer-coarse:pointer-events-none pointer-coarse:opacity-0
  pointer-coarse:group-data-selected/box:pointer-events-auto
  pointer-coarse:group-data-selected/box:opacity-100
`;

/**
 * + Track Note, on a note-less card's bottom edge (a track alone in its segment) at the left, under its titles, where the
 * note will go: hover or focus shows it. The editor opens the note's field (on touch
 * screens, on the card last tapped, lit as hover would); the owner's read view links
 * to it there (on touch screens, none: Edit is there). Hidden while the card's field
 * is open.
 */
function NotePill({
  id,
  name,
  slots,
  editHref,
}: {
  id: string;
  name?: string;
  slots?: ArticleSlots;
  editHref?: EditHref;
}) {
  const owner = { kind: 'note', id } as const;
  if (!name || !(slots?.editProse || editHref)) return null;
  return (
    <AddPill
      label="Track Note"
      name={`Add track note to ${name}`}
      href={editHref?.(owner)}
      focus={focusParam(owner)}
      // The editor's (a client render); the server's read view passes no function.
      onClick={slots?.editProse && (() => slots.editProse?.(owner))}
      className={cn(
        `
          absolute! -bottom-2 left-[calc(var(--spacing-flow-indent)-0.5rem)] z-15! opacity-0
          group-focus-within/cell:opacity-100 group-hover/cell:opacity-100
          group-has-[textarea]/cell:hidden
        `,
        slots ? TOUCH_SELECTED_CELL : 'pointer-coarse:hidden'
      )}
    />
  );
}

/**
 * + Segment Note, on a segment's top border beside its menu (two or more tracks:
 * its tracks' own notes are in their menus): as + Track Note is, for the note at the
 * top of its box (its description).
 */
function SegmentNotePill({
  segmentId,
  name,
  slots,
  editHref,
}: {
  segmentId: string;
  name?: string;
  slots?: ArticleSlots;
  editHref?: EditHref;
}) {
  const owner = { kind: 'segment', id: segmentId } as const;
  if (!name || !(slots?.editProse || editHref)) return null;
  return (
    <AddPill
      label="Segment Note"
      name={`Add note to segment ${name}`}
      href={editHref?.(owner)}
      focus={focusParam(owner)}
      // The editor's (a client render); the server's read view passes no function.
      onClick={slots?.editProse && (() => slots.editProse?.(owner))}
      className={cn(
        'opacity-0 group-focus-within/box:opacity-100 group-hover/box:opacity-100',
        slots ? TOUCH_SELECTED_BOX : 'pointer-coarse:hidden'
      )}
    />
  );
}

/**
 * + Segment Text, on a segment's bottom border at the left, under its titles (+ Track
 * Note's place; its tracks have none): a text block into the segment at its end,
 * as the end seam's Add Text to Segment (whose + is on the rail, left of the box).
 */
function SegmentTextPill({
  segmentId,
  at,
  slots,
  editHref,
}: {
  segmentId: string;
  at?: { name: string; after: string };
  slots?: ArticleSlots;
  editHref?: EditHref;
}) {
  if (!at || !(slots?.segmentText || editHref)) return null;
  const focus = { kind: 'text-end', id: segmentId } as const;
  return (
    <AddPill
      label="Segment Text"
      name={`Add text to segment ${at.name}`}
      href={editHref?.(focus)}
      focus={focusParam(focus)}
      // The editor's (a client render); the server's read view passes no function.
      onClick={slots?.segmentText && (() => slots.segmentText?.({ segmentId, after: at.after }))}
      className={cn(
        `
          absolute -bottom-2.5
          left-[calc(var(--spacing-rail)+var(--spacing-flow-indent)-0.5rem)] opacity-0
          group-focus-within/box:opacity-100 group-hover/box:opacity-100
          group-has-[textarea]/box:hidden
        `,
        slots ? TOUCH_SELECTED_BOX : 'pointer-coarse:hidden'
      )}
    />
  );
}

/** Kept in its place, with its note, so the writing around it still reads. */
function UnavailableCell({
  row,
  box,
  slots,
  editHref,
  addNote,
}: {
  row: PlaylistOtherRow;
  box: Box | null;
  slots?: ArticleSlots;
  editHref?: EditHref;
  /** No note yet, alone in its segment: its + Track Note (the track's title, for its name). */
  addNote?: string;
}) {
  const lookingUp = !!row.pending && slots?.saving !== false;
  return (
    <Card
      row={row}
      box={box}
      className="group/cell items-start border-dashed border-hairline text-text-muted"
    >
      {/* The play button's width, so titles line up. */}
      <span aria-hidden className="w-play-button shrink-0" />
      <div
        data-titles=""
        className="flex min-w-0 flex-1 flex-col pt-0.5"
        aria-busy={lookingUp || undefined}
      >
        {row.pending ? (
          // Just added: the server's render, with its details, is on its way.
          <>
            <span
              className={cn(
                'text-[15px] leading-snug',
                lookingUp && 'animate-pulse motion-reduce:animate-none'
              )}
            >
              Adding track…
            </span>
            <span className="text-[13px]">{lookingUp ? 'Looking it up.' : 'Not saved yet.'}</span>
          </>
        ) : (
          <>
            <span className="text-[15px] leading-snug">Unavailable track</span>
            <span className="text-[13px]">This recording isn&rsquo;t on Relisten anymore.</span>
          </>
        )}
        <Note id={row.id} blocks={row.prose} slots={slots} editHref={editHref} />
      </div>
      {/* The editor's menu, at the right (readers have none here). */}
      {slots?.cellMenu && <div className="shrink-0">{slots.cellMenu(row)}</div>}
      <NotePill id={row.id} name={addNote} slots={slots} editHref={editHref} />
    </Card>
  );
}
