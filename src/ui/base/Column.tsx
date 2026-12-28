'use client';

import cn from '@/lib/cn';
import React from 'react';
import Flex from './Flex';

type ColumnProps = {
  /** For links to the column (`#sources`). */
  id?: string;
  /** See columnHeading. */
  heading?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
  /**
   * 'column': a browse column. 'panel': a box on a detail page, styled like the
   * page's tables (their header row, at every width).
   */
  variant?: 'column' | 'panel';
};

/** A string heading has its dashes shown as spaces; a node (e.g. with links) is shown as-is. */
export const columnHeading = (heading: React.ReactNode) =>
  typeof heading === 'string' ? heading.trim().replaceAll('-', ' ') : heading;

const Column = ({ id, className, heading, children, variant = 'column' }: ColumnProps) => {
  return (
    <Flex
      id={id}
      className={cn(
        'relisten-column flex-1 break-words',
        variant === 'column' && 'bg-surface',
        className
      )}
      column
    >
      {columnHeading(heading) &&
        (variant === 'panel' ? (
          <div
            className="
              flex h-9 w-full shrink-0 items-center border-b border-hairline px-3 text-[11px]
              font-semibold tracking-wide text-column-subheader-text uppercase
            "
          >
            {columnHeading(heading)}
          </div>
        ) : (
          <Flex
            center
            className="
              min-h-[32px] w-full border-b border-hairline bg-column-header text-sm font-medium
              text-column-header-text capitalize max-lg:hidden
            "
          >
            {columnHeading(heading)}
          </Flex>
        ))}
      <Flex column className="flex-1 overflow-x-hidden lg:overflow-y-auto">
        {children}
      </Flex>
    </Flex>
  );
};

export default Column;
