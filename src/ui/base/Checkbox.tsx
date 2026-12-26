'use client';

import { Checkbox as BaseCheckbox } from '@base-ui/react/checkbox';
import { CheckIcon } from 'lucide-react';
import cn from '@/lib/cn';

/**
 * A checkbox, on Base UI's. `onChange` says whether Shift was held, for a list
 * that selects a range with it.
 */
export default function Checkbox({
  checked,
  onChange,
  label,
  className,
  ...rest
}: {
  checked: boolean;
  onChange: (checked: boolean, opts: { shift: boolean }) => void;
  /** Its accessible name (it has no visible label). */
  label: string;
  className?: string;
} & Record<`data-${string}`, string | undefined>) {
  return (
    <BaseCheckbox.Root
      {...rest}
      checked={checked}
      onCheckedChange={(next, details) =>
        onChange(next, { shift: (details.event as MouseEvent | undefined)?.shiftKey === true })
      }
      aria-label={label}
      className={cn(
        `
          flex size-4 cursor-pointer items-center justify-center rounded-sm border
          border-text-primary/40 bg-surface-raised text-white transition-colors outline-none
          hover:border-text-primary/70 focus-visible:ring-2 focus-visible:ring-accent
          data-checked:border-accent data-checked:bg-accent
        `,
        className
      )}
    >
      <BaseCheckbox.Indicator>
        <CheckIcon className="size-3" strokeWidth={3} aria-hidden />
      </BaseCheckbox.Indicator>
    </BaseCheckbox.Root>
  );
}
