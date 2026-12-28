import { ReactNode } from 'react';

// Under the nav ((main)/layout.tsx): the content pages' scrolling column,
// sized by the page's marker class. From lg up it's what scrolls, not the window,
// so it's marked for timber's scroll restoration: Back/Forward restore it, a link
// starts at its top, and scroll={false} keeps it. From md up its gutters hold what
// hangs in a page's margin (a playlist's rail, its pencils).
export default function ContentLayout({ children }: { children: ReactNode }) {
  return (
    <div data-timber-scroll-restoration className="flex-1 px-4 pt-2 md:px-8 lg:overflow-y-auto">
      <div
        className="
          mx-auto my-8 max-w-2xl has-[.blog-post]:max-w-xl has-[.detail-page]:my-6
          has-[.detail-page]:max-w-5xl
        "
      >
        {children}
      </div>
    </div>
  );
}
