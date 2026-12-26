'use client';

import { Link, useRouter } from '@timber-js/app/client';
import { PencilIcon } from 'lucide-react';
import { useEffect } from 'react';
import cn from '@/lib/cn';

// The ways into the editor from the owner's own read view (docs/playlist-editing.md):
// a pencil on each block of text, and Edit (or E). Each keeps the scroll position:
// the editor is the read view laid out the same, so what you were reading stays
// where it is.

/**
 * Where the text a pencil was on sat on screen when it was clicked, so the editor
 * can open its field at the same place (`takeEditAnchor`). Held for the one
 * navigation it was set for.
 */
let anchor: { focus: string; top: number } | null = null;

/** The text's place on screen, for the focus the editor opens on; once. */
export function takeEditAnchor(focus: string) {
  const taken = anchor?.focus === focus ? anchor.top : null;
  anchor = null;
  return taken;
}

/**
 * A pencil, just left of the text's first line, over what's there (it takes no
 * room): shown while its block is hovered or it has focus. None on touch screens
 * (no hover to show it; Edit and Add Description are there): not displayed, so it's
 * no tab stop and nothing a screen reader reads either.
 * Its parent is the text's box (positioned), which is what it remembers. Absolute
 * even inside a card, whose links are all raised over its play-anywhere overlay
 * (positioned relative).
 */
export function EditPencil({
  href,
  focus,
  label,
  className,
}: {
  href: string;
  /** Its `?focus=` value, to match the editor's field to this text. */
  focus: string;
  label: string;
  className?: string;
}) {
  return (
    <Link
      href={href}
      scroll={false}
      aria-label={label}
      title={label}
      onClick={(e) => {
        const box = e.currentTarget.parentElement?.getBoundingClientRect();
        anchor = box ? { focus, top: box.top } : null;
      }}
      className={cn(
        `
          absolute! top-[0.5lh] right-full z-10 flex size-6 -translate-y-1/2 items-center
          justify-center rounded-md text-text-muted opacity-0 transition-opacity
          group-hover/edit:opacity-100 hover:bg-surface-hover hover:text-text-primary
          focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-accent
          pointer-coarse:hidden
        `,
        className
      )}
    >
      <PencilIcon className="size-3.5" aria-hidden />
    </Link>
  );
}

/** Whether a key press is someone typing (a field, a contenteditable), not a shortcut. */
const typing = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || !!target.closest('input, textarea, select, [contenteditable]'));

/** Edit, the page's own way into the editor; E does the same from anywhere on the page. */
export function EditLink({ href }: { href: string }) {
  const router = useRouter();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'e' || e.repeat || e.defaultPrevented) return;
      if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || typing(e.target)) return;
      e.preventDefault();
      void router.push(href, { scroll: false });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [href, router]);
  return (
    <Link
      href={href}
      scroll={false}
      aria-keyshortcuts="E"
      title="Edit (E)"
      className="header-action"
    >
      <PencilIcon className="size-4" aria-hidden />
      {/* On phones just the pencil, so it fits beside Publish and ⋯ under Play. */}
      <span className="max-sm:sr-only">Edit</span>
    </Link>
  );
}

/** Where new text at a segment's end starts, below the box's old bottom (the composer's padding and frame). */
const TEXT_END_OFFSET = 17;

/**
 * + Track Note on a track card, + Segment Note on a segment: writing added from the thing itself,
 * a labelled pill (never a bare +, which is a seam's, on the rail). Over what's
 * there, so it takes no room. In the editor it opens the field at once (`onClick`);
 * on the owner's read view it links to the editor with that field open (`href`,
 * remembering where the text will go, so the editor opens it at the same place:
 * under a card's titles, at the top of its box, or at its end).
 */
export function AddPill({
  label,
  name,
  href,
  focus,
  onClick,
  className,
}: {
  label: string;
  /** Its accessible name ("Add note to Twist"). */
  name: string;
  href?: string;
  focus?: string;
  onClick?: () => void;
  className?: string;
}) {
  const look = cn(
    `
      z-15 inline-flex h-5 items-center gap-0.5 rounded-full bg-surface px-2 text-[11px]
      font-medium whitespace-nowrap text-text-secondary ring-1 ring-text-primary/20
      transition-opacity select-none hover:text-text-primary hover:ring-text-primary/40
      focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-accent
    `,
    className
  );
  const content = (
    <>
      <span aria-hidden>+</span> {label}
    </>
  );
  if (href)
    return (
      <Link
        href={href}
        scroll={false}
        aria-label={name}
        title={name}
        className={look}
        onClick={(e) => {
          if (!focus) return;
          const el = e.currentTarget;
          // Where its text will start: under the card's titles (a note), or at the top
          // of the box, inside its padding (an intro).
          const titles = el.closest('[data-card]')?.querySelector('[data-titles]');
          const box = el.closest('[data-box]')?.getBoundingClientRect();
          const top = titles
            ? titles.getBoundingClientRect().bottom + 4
            : box
              ? // New text at its end: in the composer that opens under its last row.
                focus.startsWith('text-end:')
                ? box.bottom + TEXT_END_OFFSET
                : box.top + 14
              : null;
          anchor = top === null ? null : { focus, top };
        }}
      >
        {content}
      </Link>
    );
  return (
    <button type="button" aria-label={name} title={name} onClick={onClick} className={look}>
      {content}
    </button>
  );
}
