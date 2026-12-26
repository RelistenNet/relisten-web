import type { MDXComponents } from 'mdx/types';
import Footnote from '@/features/blog/Footnote';
import PieChart from '@/features/blog/PieChart';
import { METADATA_BASE } from '@/lib/constants';
import { ExternalLinkIcon } from 'lucide-react';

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

export function useMDXComponents(components: MDXComponents): MDXComponents {
  return {
    ...components,
    a: MdxLink,
    Footnote,
    PieChart,
    Bleed: (props: React.ComponentProps<'div'>) => (
      <div {...props} className={`bleed ${props.className ?? ''}`} />
    ),
  };
}
