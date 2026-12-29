import type { RouteContext } from '@timber-js/app/server';
import { recordLivePlay } from '@/data/recordLivePlay';
import { livePlayReport } from '@/domain/livePlay';
import { localSession, webOrigin } from '@/lib/session/config';

// Bound the bytes read even when a proxy streams the request without Content-Length.
async function readPlay(req: Request) {
  if (!req.body) return null;
  let bytes = 0;
  const bounded = req.body.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        bytes += chunk.length;
        if (bytes > 4096) throw new RangeError('Play report too large');
        controller.enqueue(chunk);
      },
    })
  );
  return new Response(bounded).json();
}

export async function POST({ req }: RouteContext) {
  // We issue the session's CSRF token on the server. Verify the caller first.
  // Plain dev servers pick their own port and have no account session.
  const origin =
    process.env.NODE_ENV === 'development' && !localSession ? new URL(req.url).origin : webOrigin();
  if (req.headers.get('origin') !== origin) return new Response(null, { status: 403 });
  if (req.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json')
    return new Response(null, { status: 415 });

  const play = livePlayReport.safeParse(await readPlay(req).catch(() => null));
  if (!play.success) return new Response(null, { status: 400 });

  const status = await recordLivePlay(play.data).catch(() => 502);
  return new Response(null, { status, headers: { 'Cache-Control': 'private, no-store' } });
}
