import cn from '@/lib/cn';

// Two lines of a long credit, with More at the end of the second (globals.css,
// `.prose-clamp` as long playlist text, `.prose-clamp-inline`). No JavaScript: where the browser supports scroll-driven
// animations, More appears only when the text runs past those lines (the cut
// body's scroll timeline is active only while it overflows). Elsewhere every
// value the server guessed long gets it.

export default function ClampedValue({ value }: { value: string }) {
  return (
    // Above the card's link: a click on the value opens it.
    <details className="prose-clamp prose-clamp-inline group/clamp relative z-10">
      <summary
        className="
          w-fit cursor-pointer list-none text-foreground-muted select-none
          hover:text-foreground [&::-webkit-details-marker]:hidden
        "
      >
        <span className="absolute right-0 bottom-0 group-open/clamp:hidden">More</span>
        <span className="hidden group-open/clamp:inline">Less</span>
      </summary>
      <div className={cn('prose-clamp-body', 'whitespace-pre-line')}>{value}</div>
    </details>
  );
}
