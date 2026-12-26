import { useId } from 'react';

interface Props {
  /** Names as they were uploaded (a song's or a venue's), and how many tracks or shows have each. */
  titles: [title: string, tracks: number][];
  /** The last row, for the titles not listed. */
  more?: string;
  /** The song (or venue) they all are, and its page. */
  song: string;
  href: string;
  /** The line under the song's name. */
  caption: string;
}

// The rows are a fixed height so each line can start at its row's middle.
const ROW = 28;
const GAP = 6;

/** The titles one song was uploaded with, each with a line to the song it is. */
export default function TrackTitles({ titles, more, song, href, caption }: Props) {
  const rows = [...titles.map(([title]) => title), ...(more ? [more] : [])];
  const height = rows.length * (ROW + GAP) - GAP;
  const middle = height / 2;
  const fade = useId();

  return (
    <figure
      className="
        my-10 grid grid-cols-[minmax(0,12.5rem)_minmax(2rem,1fr)_auto] items-center
        sm:grid-cols-[minmax(0,14.5rem)_minmax(2rem,1fr)_auto]
      "
    >
      {/* Not a <ul>: the post's list styles would add bullets and indents. */}
      <div
        role="list"
        aria-label="Names as uploaded"
        className="grid grid-cols-1"
        style={{ gap: GAP }}
      >
        {titles.map(([title, tracks]) => (
          <div
            key={title}
            role="listitem"
            style={{ height: ROW }}
            className="
              flex items-center justify-between gap-3 rounded border border-foreground/10
              px-2.5 text-xs
            "
          >
            <span title={title} className="truncate text-foreground/70">
              {title}
            </span>
            <span className="text-foreground/40 tabular-nums">
              {tracks.toLocaleString('en-US')}
            </span>
          </div>
        ))}
        {more && (
          <div
            role="listitem"
            style={{ height: ROW }}
            className="
              flex items-center rounded border border-dashed border-foreground/10 px-2.5 text-xs
              text-foreground/40
            "
          >
            {more}
          </div>
        )}
      </div>

      <div aria-hidden className="relative text-foreground" style={{ height }}>
        <svg
          viewBox={`0 0 100 ${height}`}
          preserveAspectRatio="none"
          className="absolute inset-y-0 left-0 h-full w-[calc(100%-2px)]"
          fill="none"
          stroke={`url(#${fade})`}
        >
          {/* Faint at the titles, firmer where the lines meet. */}
          <linearGradient id={fade} gradientUnits="userSpaceOnUse" x1="0" x2="100" y1="0" y2="0">
            <stop stopColor="currentColor" stopOpacity="0.12" />
            <stop offset="1" stopColor="currentColor" stopOpacity="0.3" />
          </linearGradient>
          {rows.map((row, i) => {
            const y = i * (ROW + GAP) + ROW / 2;
            return (
              <path
                key={row}
                d={`M 0 ${y} C 55 ${y} 45 ${middle} 100 ${middle}`}
                vectorEffect="non-scaling-stroke"
              />
            );
          })}
        </svg>
        <svg
          viewBox="0 0 5 8"
          className="absolute top-1/2 right-0 h-2 w-[5px] -translate-y-1/2 text-foreground/50"
          fill="none"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M1 1 4 4 1 7" />
        </svg>
      </div>

      <figcaption className="max-w-24 pl-3 sm:max-w-44">
        <a
          href={href}
          className="inline-block text-[15px]/snug font-semibold decoration-1 sm:text-base/snug"
        >
          {song}
        </a>
        <div className="mt-1 text-xs text-balance text-foreground/50">{caption}</div>
      </figcaption>
    </figure>
  );
}
