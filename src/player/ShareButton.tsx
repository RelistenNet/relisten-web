'use client';

import { Share2Icon } from 'lucide-react';
import { toast } from 'sonner';
import { TOASTER_ID } from './toasts';
import cn from '@/lib/cn';
import Tooltip from '@/ui/base/Tooltip';

/**
 * Shares a page: the system share sheet where there is one (phones), else the
 * link copied. `href` is the page's path; the origin is the visitor's.
 */
export default function ShareButton({
  href,
  title,
  className,
}: {
  href: string;
  title: string;
  className?: string;
}) {
  const share = async () => {
    const url = new URL(href, location.origin).toString();
    if (navigator.share) {
      // Dismissing the sheet rejects: nothing to report.
      await navigator.share({ title, url }).catch(() => {});
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      toast.success('Link copied', { toasterId: TOASTER_ID });
    } catch {
      toast.error("Couldn't copy the link", { toasterId: TOASTER_ID });
    }
  };
  return (
    <Tooltip content="Share" align="top">
      <button
        type="button"
        onClick={share}
        aria-label={`Share ${title}`}
        className={cn(
          `
            inline-flex rounded-full p-2 text-text-muted hover:bg-surface-hover
            hover:text-text-primary focus-visible:outline-2 focus-visible:outline-offset-2
            focus-visible:outline-accent
          `,
          className
        )}
      >
        <Share2Icon className="size-4.5" aria-hidden />
      </button>
    </Tooltip>
  );
}
