'use client';

import cn from '@/lib/cn';

// Two lines of a long credit, with the value itself as the toggle for the
// rest. CSS can't tell whether clamped text overflows in every browser
// (scroll-state queries are Chrome-only), so a ResizeObserver measures it and
// marks text that fits with `data-fits`. CSS hides "More" and the toggle from
// there: no React state.

const fits = (text: HTMLElement) => {
  const details = text.closest('details');
  const summary = details?.querySelector('summary');
  const check = () => {
    // Open, the text is unclamped, so it always fits. Keep the closed answer.
    if (!details || details.open) return;
    const fit = text.scrollHeight <= text.clientHeight;
    details.toggleAttribute('data-fits', fit);
    // A toggle that would reveal nothing leaves the tab order.
    if (summary) summary.tabIndex = fit ? -1 : 0;
  };
  const observer = new ResizeObserver(check);
  observer.observe(text);
  return () => observer.disconnect();
};

/**
 * `value` clamped; open, `full` when given (notes previewed by their excerpt),
 * else `value` in full. With a different `full` there's always more to show.
 */
export default function ClampedValue({ value, full }: { value: string; full?: string }) {
  const more = full !== undefined && full !== value;
  return (
    // Above the card's link while it toggles; when the text fits, clicks fall
    // through to the link, which selects the tape.
    <details className="group relative z-10 data-fits:pointer-events-none">
      <summary className="cursor-pointer list-none group-data-fits:cursor-auto [&::-webkit-details-marker]:hidden">
        <span
          ref={more ? undefined : fits}
          className={cn('line-clamp-2 group-open:line-clamp-none', more && 'group-open:hidden')}
        >
          {value}
        </span>
        {more && <span className="hidden group-open:block">{full}</span>}
        <span
          aria-hidden
          className="text-foreground-muted group-open:hidden group-data-fits:hidden hover:text-foreground"
        >
          More
        </span>
        <span
          aria-hidden
          className="hidden text-foreground-muted group-open:inline hover:text-foreground"
        >
          Less
        </span>
      </summary>
    </details>
  );
}
