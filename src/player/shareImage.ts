import { href } from '@timber-js/app/routes';
import { toast } from 'sonner';
import { shareImageSearchParams } from '@/lib/searchParams/shareImageSearchParams';
import { publicCodeOf, shareLinkHref, type ShareMoment } from '@/lib/shareLink';
import { playerActor, playbackActor } from './runtime';
import { playingFromContext } from './queue/model';
import { TOASTER_ID } from './toasts';

const TOAST_ID = 'share-image';
/** How long the image may take: a stalled request fails, and says so, instead of spinning. */
const IMAGE_TIMEOUT_MS = 15_000;

/**
 * Share as Image: the playing track at the playhead, as a PNG whose QR code
 * opens it there (src/app/share-image). Phones get the share sheet with the
 * image; elsewhere it's copied, or else downloaded. The position is read once,
 * when it's asked for.
 */
export async function shareCurrentAsImage(): Promise<void> {
  const queue = playerActor.getSnapshot().context.queue;
  const item = queue.current?.item;
  if (!item?.trackSlug) return;
  const t = Math.floor(playbackActor.getSnapshot().context.currentTime);

  // A published playlist's own entry playing (not one queued with Play Next):
  // the link opens the playlist there. A creator's own playlist never shows.
  const code = playingFromContext(queue) ? publicCodeOf(queue.context?.href) : undefined;
  const playlist = code && item.entryId ? { code, entry: item.entryId } : undefined;

  const moment: ShareMoment = {
    artistSlug: item.artistSlug,
    date: item.date,
    trackSlug: item.trackSlug,
    sourceId: item.sourceId,
    topTape: item.topTape,
    t,
    playlist,
  };
  const url = new URL(shareLinkHref(moment), location.origin).toString();
  const title = `${item.title} · ${item.artistName} · ${item.date}`;
  const imageUrl = href(
    '/share-image/[showId]/[trackId].png',
    { showId: item.showId, trackId: item.trackId },
    shareImageSearchParams.buildSearchParams({
      t,
      playlist: playlist?.code ?? null,
      entry: playlist?.entry ?? null,
    })
  );

  // Copying can start now, in the click: Safari allows a clipboard write only
  // while the click's activation lasts, and takes the image as a promise.
  const blob = fetch(imageUrl, { signal: AbortSignal.timeout(IMAGE_TIMEOUT_MS) }).then((res) => {
    if (!res.ok) throw new Error(`Share image: ${res.status}`);
    return res.blob();
  });
  blob.catch(() => {});

  const name = fileName(item.artistSlug, item.date, item.trackSlug);
  toast.loading('Making the image…', { toasterId: TOASTER_ID, id: TOAST_ID });
  if (!usesShareSheet()) {
    await copyOrDownload(blob, name);
    return;
  }

  let data: ShareData;
  try {
    data = { files: [new File([await blob], name, { type: 'image/png' })], title, url };
  } catch {
    toast.error("Couldn't make the image", { toasterId: TOASTER_ID, id: TOAST_ID });
    return;
  }
  try {
    await navigator.share(data);
    toast.dismiss(TOAST_ID);
  } catch (err) {
    // The image took a while: the click's permission to share ran out. One more tap.
    if (err instanceof DOMException && err.name === 'NotAllowedError') {
      toast.success('Image ready', {
        toasterId: TOASTER_ID,
        id: TOAST_ID,
        action: { label: 'Share', onClick: () => void navigator.share(data).catch(() => {}) },
      });
      return;
    }
    // Dismissing the sheet rejects: nothing to report.
    toast.dismiss(TOAST_ID);
  }
}

/** Phones and tablets whose share sheet takes images. Desktops copy: pasting is how they share. */
function usesShareSheet(): boolean {
  if (!matchMedia('(pointer: coarse)').matches || !navigator.canShare) return false;
  return navigator.canShare({ files: [new File([], 'probe.png', { type: 'image/png' })] });
}

async function copyOrDownload(blob: Promise<Blob>, name: string): Promise<void> {
  try {
    if (typeof ClipboardItem === 'undefined') throw new Error('No ClipboardItem');
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
    toast.success('Image copied', { toasterId: TOASTER_ID, id: TOAST_ID });
    return;
  } catch {
    // No image clipboard (Firefox, without permission): a download instead.
  }
  try {
    const objectUrl = URL.createObjectURL(await blob);
    const a = document.createElement('a');
    a.href = objectUrl;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 10_000);
    toast.success('Image downloaded', { toasterId: TOASTER_ID, id: TOAST_ID });
  } catch {
    toast.error("Couldn't make the image", { toasterId: TOASTER_ID, id: TOAST_ID });
  }
}

const fileName = (artistSlug: string, date: string, trackSlug: string) =>
  `${artistSlug}-${date}-${trackSlug}.png`;
