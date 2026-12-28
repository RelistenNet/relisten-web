import { brandIcon } from '@/lib/brand';
import cn from '@/lib/cn';

// The same mark as the browser icon, downsampled from relisten-mobile/assets/icon.png.
export default function BrandMark({ className }: { className?: string }) {
  return (
    <img
      src={brandIcon}
      alt=""
      width={24}
      height={24}
      className={cn(
        'size-6 shrink-0 rounded-[5px] outline-1 -outline-offset-1 outline-black/15',
        className
      )}
    />
  );
}
