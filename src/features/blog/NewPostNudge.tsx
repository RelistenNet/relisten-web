'use client';

import { Link, usePathname } from '@timber-js/app/client';
import { href } from '@timber-js/app/routes';
import { XIcon } from 'lucide-react';
import { isBefore, parseISO, subDays } from 'date-fns';
import { useState } from 'react';
import { blogSeenCookie } from '@/lib/blogSeenCookie';
import cn from '@/lib/cn';
import Tooltip from '@/ui/base/Tooltip';
import NewPostBadge from './NewPostBadge';

/**
 * Whether to point the visitor at a new post: there is one (latestNewPost),
 * and they haven't opened the blog in the last 30 days. blog/middleware.ts
 * sets the cookie server-side; this hides while on /blog, and the pathname
 * change on the way out re-reads the fresh cookie.
 */
function useUnseenPost(hasNewPost: boolean) {
  const [seen, setSeen] = blogSeenCookie.useCookie();
  const [now] = useState(() => new Date());
  const onBlog = usePathname().startsWith('/blog');
  const unseen = hasNewPost && !onBlog && (!seen || isBefore(parseISO(seen), subDays(now, 30)));
  // Dismissing counts as seeing the blog: the note and the menu's badge go.
  return [unseen, () => setSeen(new Date().toISOString())] as const;
}

/**
 * A folded note peeking up over the nav bar's bottom edge while there's an unread
 * post; it rises into view on hover. Not a nav item: it sits
 * just outside the nav's buttons (the parent is relative), clipped at the
 * edge, and takes no space among them.
 */
export function NewPostNudge({
  post,
  className,
}: {
  post: { slug: string; title: string } | null;
  className?: string;
}) {
  const [unseen, dismiss] = useUnseenPost(post !== null);
  if (!post) return null;

  // Stays mounted once read or dismissed, so the note can sink back below the
  // nav's edge rather than vanish; inert keeps it out of reach meanwhile. The
  // tooltip is a light-dismiss popover, so the click that hides it closes it.
  const label = `New post: ${post.title}`;
  return (
    <Tooltip
      content={unseen ? label : null}
      className={cn('group/nudge absolute inset-y-0 w-8', className)}
    >
      <Link
        href={href('/blog/[slug]', { slug: post.slug })}
        prefetch={false}
        aria-label={label}
        inert={!unseen}
        className="
          relative flex h-full justify-center overflow-hidden
          focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent
        "
      >
        {/* The label rides on the note: both rise on hover. */}
        <span
          className={cn(
            `
            absolute bottom-0 flex translate-y-[15px] flex-col items-center gap-1 text-text-muted
            transition-[translate,color,opacity] duration-300 ease-out
            group-focus-within/nudge:translate-y-[5px] group-focus-within/nudge:text-text-primary
            group-hover/nudge:translate-y-[5px] group-hover/nudge:text-text-primary
            motion-reduce:transition-none
          `,
            // Beats the hover lift: the pointer is still over it after the click.
            !unseen && 'translate-y-full! opacity-0'
          )}
        >
          <span
            className="
          hidden rounded-full bg-primary p-1 text-[0.6rem] leading-none font-medium
          tracking-wide whitespace-nowrap text-foreground
        "
          >
            post
          </span>
          <Note className="w-6 -rotate-[5deg]" />
        </span>
      </Link>
      {/* On hover, by the raised note's corner. */}
      <button
        type="button"
        aria-label="Dismiss new post"
        onClick={dismiss}
        inert={!unseen}
        className={cn(
          `
            absolute top-2.5 -right-2 grid size-5 cursor-pointer place-items-center rounded-full
            text-text-muted opacity-0 transition-opacity
            group-focus-within/nudge:opacity-100 group-hover/nudge:opacity-100
            hover:bg-surface-hover hover:text-text-primary
            focus-visible:outline-2 focus-visible:outline-accent
          `,
          !unseen && 'opacity-0!'
        )}
      >
        <XIcon className="size-3" aria-hidden="true" />
      </button>
    </Tooltip>
  );
}

/** The Site menu's Blog row: "New" while the nav shows the chip. */
export function BlogRowBadge({ hasNewPost }: { hasNewPost: boolean }) {
  if (!useUnseenPost(hasNewPost)[0]) return null;
  return <NewPostBadge className="ml-auto" />;
}

/** A hand-drawn sheet: a wobbly outline, a folded corner, and squiggles for writing. */
function Note({ className }: { className?: string }) {
  const scribble = (y: number, waves: number) =>
    `M5.5 ${y}q1.6-1.2 3.2 0` + 't3.2 0'.repeat(waves - 1);
  return (
    <svg
      viewBox="0 0 24 30"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path
        d="M2.2 2.4C6 2.1 10.5 2.6 15.2 2.2l6.6 6.4c-.3 5.4.3 12.4-.1 19.2-6.7.4-13.7-.2-19.4.2.3-8-.4-18 .1-25.6z"
        strokeWidth="1.25"
      />
      <path d="M15.2 2.2c-.2 2.3.2 4.6-.1 6.6 2.3-.2 4.5.1 6.7-.2" strokeWidth="1.25" />
      <path d={scribble(8, 2)} strokeWidth="1.5" />
      <g strokeWidth="1" opacity="0.7">
        <path d={scribble(14, 4)} />
        <path d={scribble(18.5, 4)} />
        <path d={scribble(23, 2)} />
      </g>
    </svg>
  );
}
