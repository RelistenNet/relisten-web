'use client';

import cn from '@/lib/cn';
import React from 'react';
import Flex from './Flex';
import { columnHeading } from './Column';
import { simplePluralize } from '@/lib/utils';

type ToggleConfig = {
  type: 'sort' | 'filter';
  isActive: boolean;
  isDefault?: boolean;
  onToggle: () => void;
  title: string;
  icon?: React.ReactNode;
  label?: string;
};

type ColumnWithToggleControlsProps = {
  /** See columnHeading. */
  heading?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
  toggles?: ToggleConfig[];
  filteredCount?: number;
  totalCount?: number;
  onClearFilters?: () => void;
  subHeader?: React.ReactNode;
  scrollContainerRef?: React.Ref<HTMLDivElement>;
};

const ColumnWithToggleControls = ({
  className,
  heading,
  children,
  toggles = [],
  filteredCount,
  totalCount,
  onClearFilters,
  subHeader,
  scrollContainerRef,
}: ColumnWithToggleControlsProps) => {
  const hiddenRows =
    typeof totalCount === 'number' && typeof filteredCount === 'number'
      ? totalCount - filteredCount
      : 0;

  return (
    <Flex
      className={cn('relisten-column relative flex-1 bg-surface break-words', className)}
      column
    >
      {heading && (
        // The title is centered on the column: equal side tracks, the toggles at
        // the end of the right one. The right track never shrinks below the
        // toggles, so a long title gives way (and truncates) instead of
        // running under them.
        <div
          className="
          grid min-h-[44px] w-full grid-cols-[1fr_minmax(0,max-content)_1fr] items-center gap-2
          border-b border-hairline bg-column-header px-3 text-base font-medium
          text-column-header-text capitalize lg:min-h-[32px] lg:px-2 lg:text-sm
        "
        >
          <span />
          <span className="truncate text-center">{columnHeading(heading)}</span>

          <Flex className="gap-1 justify-self-end whitespace-nowrap">
            {toggles.map((toggle, index) => (
              <button
                key={index}
                onClick={toggle.onToggle}
                className={cn(
                  'flex cursor-pointer items-center gap-1 rounded p-1 transition-all duration-200',
                  'hover:scale-105 active:scale-95',
                  toggle.isActive && !toggle.isDefault
                    ? toggle.type === 'filter'
                      ? `
                        bg-emerald-500/10 font-medium text-emerald-600 ring-1 ring-emerald-400/40
                        hover:bg-emerald-500/15 dark:text-emerald-400
                      `
                      : 'bg-accent/10 font-medium text-accent ring-1 ring-accent/40 hover:bg-accent/15'
                    : `
                      bg-column-header-text/5 text-column-header-text/70
                      hover:bg-column-header-text/10 hover:text-column-header-text
                    `,
                  toggle.label && 'text-[10px]'
                )}
                title={toggle.title}
              >
                {toggle.icon}
                {toggle.label && <span>{toggle.label}</span>}
              </button>
            ))}
          </Flex>
        </div>
      )}
      {subHeader}
      <Flex ref={scrollContainerRef} column className="flex-1 overflow-x-hidden overflow-y-auto">
        {filteredCount !== undefined && totalCount !== undefined && filteredCount < totalCount && (
          <div className="m-2 flex items-center justify-between rounded bg-accent/10 px-3 py-1.5 text-xs text-accent">
            <span>
              {filteredCount === 0
                ? `All ${simplePluralize('row', hiddenRows)} hidden`
                : `${simplePluralize('row', hiddenRows)} hidden`}
            </span>
            <button
              onClick={onClearFilters}
              className="cursor-pointer rounded px-1.5 py-0.5 font-medium hover:bg-accent/15"
            >
              Clear
            </button>
          </div>
        )}
        <div>{children}</div>
      </Flex>
    </Flex>
  );
};

export default ColumnWithToggleControls;
