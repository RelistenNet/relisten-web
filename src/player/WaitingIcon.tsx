import { LoaderCircleIcon } from 'lucide-react';
import cn from '@/lib/cn';

/**
 * In place of Pause while playback waits for audio (useWaitingForAudio): a
 * start still downloading, a moment for most, a few seconds for a range deep
 * into a long file. Fades in quickly, so a fast start reads as a blink.
 */
export default function WaitingIcon({ className }: { className: string }) {
  return (
    // Its own box to fade in: the icon's animation is the spin.
    <span className="inline-flex animate-in duration-150 fade-in">
      <LoaderCircleIcon
        className={cn('animate-spin motion-reduce:animate-none', className)}
        aria-hidden
      />
    </span>
  );
}
