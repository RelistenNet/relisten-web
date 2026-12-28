import cn from '@/lib/cn';
import { RECORDING_KIND_LABEL, type RecordingKind } from '@/lib/recordingNotes';
import Tag from '@/ui/base/Tag';

/** A tape's recording type (SBD, AUD, Matrix, FM), or a muted "?" when it isn't published. */
export default function RecordingBadge({
  kind,
  className,
}: {
  kind?: RecordingKind;
  className?: string;
}) {
  return (
    <Tag variant="neutral" className={cn('ml-0', !kind && 'text-foreground-muted', className)}>
      <abbr
        title={kind ? RECORDING_KIND_LABEL[kind] : 'Recording type unknown'}
        className="no-underline"
      >
        {kind ?? '?'}
      </abbr>
    </Tag>
  );
}
