import { Link } from '@timber-js/app/client';
import { myPlaylistsHref } from '@/lib/searchParams/publicPlaylistsSearchParams';
import PageHeader, { type StatItem } from '@/ui/base/PageHeader';
import { ALL_ARTISTS_CRUMB, type Crumb } from '@/ui/base/crumbs';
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
import { numberFormat } from '@/lib/utils';
import { ShowQueueActions } from '@/player/QueueButtons';
import { SongQueueProvider } from '@/player/SongQueue';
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
} from './flow';
import type { PlaylistView } from './rows';
import SeekLink from './SeekLink';
import TrackCardPlayer from './TrackCardPlayer';
import TrackLoadDot from '@/player/TrackLoadDot';
import TextToggle, { FullTextScope } from './TextToggle';
import { isTrackRow, type PlaylistOtherRow, type PlaylistTrackRow } from './spec';

// A playlist, read like a post: a byline and lede, then the author's writing
// with the tracks embedded in it as cards. The same layout for a published
// playlist, a listener's own, and the editor (PlaylistEditor), which passes slots
// for its controls; the read pages pass none. The flow is one column of rows
// (flow.ts), each a rail cell and a content cell, so the rail can't break.
// Descriptions are the guide Markdown subset, sanitized on the server
// (src/lib/guideMarkdown); their timestamps play. No server imports and no
// hooks: it renders on either side.

export type { GapAt, ProseOwner } from './flow';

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
  /**
   * Opens the composer after a row: at the end of a group (its text going into
   * the group), or after a track that's in none.
   */
  addText?: (at: { after: string; segmentId?: string }) => void;
  /** A section's or group's menu, at its box's top-right corner. */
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

/** A drag's source and its image's label, as a row's or box's `data-drag`. */
export type DragSpec = { source: DragSource; label: string };

/** "27 min", "1 hr 12 min". */
export function readableDuration(seconds: number) {
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  return `${hours} hr${minutes % 60 ? ` ${minutes % 60} min` : ''}`;
}

export type PlaylistCrumb = Crumb;

/** The public list every published playlist is in. */
export const PUBLIC_PLAYLISTS_CRUMB: PlaylistCrumb = {
  label: 'Playlists',
  href: href('/playlists'),
};
/** The creator's own list: the playlists listing, filtered to them. */
export const OWN_PLAYLISTS_CRUMB: PlaylistCrumb = {
  label: 'My Playlists',
  href: myPlaylistsHref(),
};

export default function PlaylistArticle({
  view,
  byline = [],
  actions,
  slots,
  publicPlaylistId,
  crumb,
}: {
  view: PlaylistView;
  /** The byline's leading items ("By alice", a link back, "Published"). */
  byline?: ReactNode[];
  /** At the right of the play row, the main one first (Edit, Done, Follow). */
  actions?: ReactNode;
  slots?: ArticleSlots;
  /** Set on the public page only: plays started here are credited to the playlist. */
  publicPlaylistId?: string;
  /** Above the title: the list the playlist is in ("Playlists ›", "Your Playlists ›"). */
  crumb?: PlaylistCrumb;
}) {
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

  return (
    // The whole article shares the queue: a timestamp in any prose plays from it.
    <SongQueueProvider label={view.name} items={items} playlistId={publicPlaylistId}>
      {/* ?text=full, read on the client: switching it renders nothing on the server. */}
      <FullTextScope>
        <article className="detail-page flex flex-col gap-6">
          {/* The detail pages' header layout, at the column's width: its stats end where the
              cards do, rather than out at the page's edge. */}
          <div className="max-w-2xl">
            <PageHeader
              crumbs={crumb && [ALL_ARTISTS_CRUMB, crumb]}
              title={slots?.title ?? view.name}
              meta={
                byline.some(Boolean)
                  ? [
                      <span key="byline" className="[&_a]:text-text-muted [&_a:hover]:text-accent">
                        {byline.filter(Boolean).map((item, i) => (
                          <span key={i}>
                            {i > 0 && <span aria-hidden> · </span>}
                            {item}
                          </span>
                        ))}
                      </span>,
                    ]
                  : undefined
              }
              stats={stats}
            >
              <Prose
                owner={{ kind: 'playlist' }}
                blocks={view.description}
                slots={slots}
                className="-mt-1 max-w-measure text-text-secondary"
              />
            </PageHeader>
          </div>

          {/* The tracks and writing keep the column they were written for, as the header does. */}
          <div className="flex max-w-2xl flex-col gap-6">
            {/* Playing on the left; the page's own actions (Edit, Follow) at the right. */}
            <div className="flex flex-wrap items-center gap-2">
              {items.length > 0 && <ShowQueueActions playlist />}
              {slots?.toolbar}
              {!slots && hasLongProse(view) && <TextToggle />}
              {actions && (
                <div className="ms-auto flex flex-wrap items-center gap-2">{actions}</div>
              )}
            </div>
            {blocks.length === 0 && !slots ? (
              <p className="text-text-muted">Nothing here yet.</p>
            ) : (
              // Rows sit flush (spacing is rows too). Each row's rail cell is the first
              // column; from md up it hangs in the margin, so content lines up with the header.
              <div className="flex flex-col md:-ml-rail">
                {groups.map((group) =>
                  group.segmentId && group.tone ? (
                    // A section's or group's rows together: its segment drags as one,
                    // by its label.
                    <div
                      key={group.key}
                      data-drag={dragAttr(slots?.drag?.(group))}
                      className="group/box relative flex flex-col"
                    >
                      {slots && (
                        <BoxFrame
                          menu={slots.boxMenu?.({ segmentId: group.segmentId, tone: group.tone })}
                          onAddText={
                            slots.addText &&
                            (() => {
                              const after = group.rows.at(-1)?.key;
                              if (group.segmentId && after)
                                slots.addText?.({ segmentId: group.segmentId, after });
                            })
                          }
                        />
                      )}
                      {group.rows.map((row) => (
                        <Row key={row.key} row={row} slots={slots} animate={animate} />
                      ))}
                    </div>
                  ) : (
                    <Fragment key={group.key}>
                      {group.rows.map((row) => (
                        <Row
                          key={row.key}
                          row={row}
                          slots={slots}
                          animate={animate}
                          // A track in no group gets its own Add Text, as a group does.
                          onAddText={
                            row.kind === 'track' && slots?.addText
                              ? () => slots.addText?.({ after: row.key })
                              : undefined
                          }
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

function Row({
  row,
  slots,
  animate,
  onAddText,
}: {
  row: FlowRow;
  slots?: ArticleSlots;
  animate: boolean;
  onAddText?: () => void;
}) {
  // The editor: where a drop on this row lands (the drag wiring reads it), and the
  // indicator it draws while one's over it: over the row, so nothing moves.
  const drop = slots && row.drop ? JSON.stringify(row.drop) : undefined;
  const body = (
    <div className="group/row flex">
      <Rail rail={row.rail} />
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
        <RowContent row={row} slots={slots} drop={drop} />
        {onAddText && <AddTextButton onClick={onAddText} reveal="row" />}
      </div>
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
 * The editor's frame for a section or group, drawn over its rows (it takes no
 * room): a group's dashed outline, its label on the top border (which is what
 * drags the box), and its menu at the top-right corner.
 */
/**
 * Whether the editor draws each group's dashed outline and its label. Off for now
 * (hidden while we look at the editor without them): a group is still moved from
 * its menu (Move Group Up/Down), and its rows drag on their own.
 */
const SHOW_GROUP_FRAME = false;

function BoxFrame({ menu, onAddText }: { menu?: ReactNode; onAddText?: () => void }) {
  // One frame for every group, tinted or not: the tint (on its rows) is what readers
  // will see boxed, a group with writing in it; the outline is the editor's.
  return (
    <>
      {SHOW_GROUP_FRAME && (
        <>
          <div
            aria-hidden
            className="
          pointer-events-none absolute -inset-x-1 -inset-y-[3px] rounded-2xl border
          border-dashed border-text-primary/20
        "
          />
          <span
            title="Drag to move"
            className="
          absolute -top-[9px] left-12 z-20 cursor-grab rounded-full bg-surface px-1.5
          text-[10px] leading-[18px] font-semibold tracking-wide text-text-muted uppercase
          select-none active:cursor-grabbing
        "
          >
            Group
          </span>
        </>
      )}
      {menu && <div className="absolute -top-4 right-1 z-20">{menu}</div>}
      {onAddText && <AddTextButton onClick={onAddText} reveal="box" />}
    </>
  );
}

/**
 * Add Text, on a box's or a track's bottom edge at the left (under the titles),
 * over the row below, so showing it (on hover, focus, and always on touch) moves
 * nothing; hidden while a field in it is open. `reveal`: which hover shows it.
 */
function AddTextButton({ onClick, reveal }: { onClick: () => void; reveal: 'box' | 'row' }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        `
          absolute -bottom-[9px] left-12 z-20 inline-flex items-center gap-1 rounded-full
          bg-surface px-1.5 text-[10px] leading-[18px] font-semibold tracking-wide
          text-accent uppercase opacity-0 transition-opacity select-none
          hover:brightness-125 focus-visible:opacity-100 focus-visible:outline-2
          focus-visible:outline-accent pointer-coarse:opacity-100
        `,
        // Not while a field in it is open: that's the text being written.
        reveal === 'box'
          ? 'group-focus-within/box:opacity-100 group-hover/box:opacity-100 group-has-[textarea]/box:hidden'
          : 'group-focus-within/row:opacity-100 group-hover/row:opacity-100 group-has-[textarea]/row:hidden'
      )}
    >
      <span aria-hidden>+</span> Add Text
    </button>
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
  return cn('bg-text-primary/[0.035]', boxCorners(box));
}

function RowContent({ row, slots, drop }: { row: FlowRow; slots?: ArticleSlots; drop?: string }) {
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
        <TrackCell row={row.row} box={row.box} slots={slots} />
      ) : (
        <UnavailableCell row={row.row} box={row.box} slots={slots} />
      );
    case 'prose':
      return (
        <Prose
          owner={row.owner}
          blocks={row.prose}
          slots={slots}
          className={cn(
            // The author's longer writing, between the tracks: it starts where their
            // titles do, so it reads as one column with them; about 65 characters a
            // line; a touch softer than the titles, as commentary on them.
            `
              max-w-[calc(var(--spacing-measure)+var(--spacing-flow-indent))] pl-flow-indent
              text-text-primary/85
            `,
            // In a section's box: its tint and corners, and room inside it.
            // The box spans the row; the text inside keeps its measure.
            row.box && cn('max-w-none py-3 pr-4 *:max-w-measure', boxCorners(row.box)),
            !row.box && 'rounded-xl',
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

function Rail({ rail }: { rail: RailCell }) {
  return (
    <div aria-hidden className="relative w-rail shrink-0">
      {rail.dot ? (
        <>
          {rail.above && <RailLine className="top-0 h-dot-y" />}
          {rail.below && <RailLine className="top-dot-y bottom-0" />}
          {/* On the line, level with the play button. Filled while its track is the one playing. */}
          <span
            className="
              absolute top-dot-y left-rail-center size-2 -translate-1/2 rounded-full border
              border-text-primary/30 group-has-[[data-current-track]]/row:border-accent
              group-has-[[data-current-track]]/row:bg-accent
            "
          />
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
        pl-[calc(var(--spacing-flow-indent)-1px)]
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
 * What the author wrote, in the prose voice. Children go first (the rail). The
 * editor's slots can replace the text (while it's being edited) and add a menu;
 * with neither and no text, nothing renders.
 */
export function Prose({
  owner,
  blocks,
  slots,
  className,
  children,
}: {
  owner: ProseOwner;
  blocks?: GuideBlock[];
  slots?: ArticleSlots;
  className?: string;
  children?: ReactNode;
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
        'group/prose text-[15px] leading-relaxed text-pretty wrap-anywhere text-text-primary',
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
      {children}
      {editing ?? (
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
      )}
    </div>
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
export const isLongProse = (blocks: GuideBlock[] | undefined) =>
  !!blocks && estimatedLines(blocks, PHONE_LINE_CHARACTERS) > CLAMP_LINES;

/**
 * Long text, compact: a closed `<details>` whose content still shows, cut to its
 * first lines, with Show More under it (globals.css, `.prose-clamp`). Opening it
 * shows the rest; the page's `?text=full` shows every one's.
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

/** A track's note, under its show line. */
function Note({ id, blocks, slots }: { id: string; blocks?: GuideBlock[]; slots?: ArticleSlots }) {
  return <Prose owner={{ kind: 'note', id }} blocks={blocks} slots={slots} className="mt-1" />;
}

/**
 * One track: play, title, the show it's from, its note, and its length. A click
 * anywhere plays it (PlayTrackRow); Play next / Add to queue show on hover, and
 * the menu always (the only place for them on touch screens).
 */
function TrackCell({
  row,
  box,
  slots,
}: {
  row: PlaylistTrackRow;
  box: Box | null;
  slots?: ArticleSlots;
}) {
  const name = `${row.trackTitle ?? 'Track'}, ${row.date}`;
  // The venue and its town, as one link to the venue's page.
  const venue = row.location ? `${row.venueName}, ${row.location}` : row.venueName;
  return (
    <Card
      row={row}
      box={box}
      className={cn(
        box?.tone !== 'section' && 'bg-text-primary/[0.035]',
        `
          group/cell items-start transition-colors
          hover:bg-text-primary/[0.06]
          has-[[data-current-track]]:bg-accent/10 [&_a,&_button]:relative [&_a,&_button]:z-10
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
        }}
        name={name}
        length={row.songDuration ?? undefined}
        menu={slots?.cellMenu?.(row)}
      >
        <div className="flex min-w-0 flex-1 flex-col pt-0.5">
          <span className="flex min-w-0 items-center gap-2">
            <span className="truncate text-[15px] leading-snug font-medium">
              {row.trackTitle ?? 'Untitled'}
            </span>
            <TrackLoadDot entryKey={row.queueKey} />
          </span>
          <span className="truncate text-[13px] text-text-muted">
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
          <Note id={row.id} blocks={row.prose} slots={slots} />
        </div>
      </TrackCardPlayer>
    </Card>
  );
}

/** Kept in its place, with its note, so the writing around it still reads. */
function UnavailableCell({
  row,
  box,
  slots,
}: {
  row: PlaylistOtherRow;
  box: Box | null;
  slots?: ArticleSlots;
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
      <div className="flex min-w-0 flex-1 flex-col pt-0.5" aria-busy={lookingUp || undefined}>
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
        <Note id={row.id} blocks={row.prose} slots={slots} />
      </div>
      {/* The editor's menu, at the right (readers have none here). */}
      {slots?.cellMenu && <div className="shrink-0">{slots.cellMenu(row)}</div>}
    </Card>
  );
}
