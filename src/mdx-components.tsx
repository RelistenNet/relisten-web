import type { MDXComponents } from 'mdx/types';
import Footnote from '@/features/blog/Footnote';
import PieChart from '@/features/blog/PieChart';
import PlaylistPreview from '@/features/playlist/PlaylistPreview';
import SearchPreview from '@/features/blog/SearchPreview';
import TapePreview from '@/features/blog/TapePreview';
import TrackTitles from '@/features/blog/TrackTitles';
import { METADATA_BASE } from '@/lib/constants';
import { ExternalLinkIcon } from 'lucide-react';
import { isValidElement } from 'react';
import slugify from 'slugify';

/** A web link off relisten.net; relative, `#` and `mailto:` links aren't. */
function isExternal(href: string | undefined) {
  if (!href || !URL.canParse(href, METADATA_BASE)) return false;
  const url = new URL(href, METADATA_BASE);
  return /^https?:$/.test(url.protocol) && url.hostname !== METADATA_BASE.hostname;
}

/** A Markdown link. An external one opens in a new tab and says so with an icon. */
function MdxLink({ children, ...props }: React.ComponentProps<'a'>) {
  if (!isExternal(props.href)) return <a {...props}>{children}</a>;
  return (
    <a {...props} target="_blank" rel="noreferrer">
      {children}
      {/* The word joiner keeps the icon on the line of the link's last word. */}
      {'\u2060'}
      <ExternalLinkIcon
        className="ml-[0.2em] inline-block size-[0.75em] align-baseline"
        role="img"
        aria-label="(opens in a new tab)"
      />
    </a>
  );
}

/** The words in a heading, through any emphasis, code or links. */
function textOf(node: React.ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textOf).join('');
  if (isValidElement<React.PropsWithChildren>(node)) return textOf(node.props.children);
  return '';
}

/** A heading's anchor, so `[Search](#relisten-search)` links to "## Relisten Search". */
const headingId = (children: React.ReactNode) =>
  slugify(textOf(children), { lower: true, strict: true }) || undefined;

export function useMDXComponents(components: MDXComponents): MDXComponents {
  return {
    ...components,
    a: MdxLink,
    h2: (props: React.ComponentProps<'h2'>) => (
      <h2 id={headingId(props.children)} {...props} className="scroll-mt-4" />
    ),
    h3: (props: React.ComponentProps<'h3'>) => (
      <h3 id={headingId(props.children)} {...props} className="scroll-mt-4" />
    ),
    Footnote,
    PieChart,
    PlaylistPreview,
    SearchPreview,
    TapePreview,
    TrackTitles,
    Bleed: (props: React.ComponentProps<'div'>) => (
      <div {...props} className={`bleed ${props.className ?? ''}`} />
    ),
  };
}
