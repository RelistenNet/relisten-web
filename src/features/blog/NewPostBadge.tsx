import cn from '@/lib/cn';

/** "New", on a post published in the last 30 days (isNewPost): the blog index and the nav's Blog row. */
export default function NewPostBadge({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        `
          inline-flex items-center rounded-full bg-relisten-500 px-1.5 py-px text-[0.625rem]
          leading-4 font-semibold tracking-wider text-white uppercase
        `,
        className
      )}
    >
      New
    </span>
  );
}
