import 'server-only';
import { postApiV4LivePlay } from '@/api/generated/client';
import type { LivePlayReport } from '@/domain/livePlay';
import { sessionCookie } from '@/lib/session/sessionCookie';
import { prepareCsrfRequest } from './session';

async function guestPlay({ track_id, playlist_id }: LivePlayReport) {
  const { status } = await postApiV4LivePlay({ track_id, playlist_id, app_type: 'web' });
  return status === 200 ? 204 : status;
}

/** The User Service already counts live uploads toward popularity. Only a
 * missing or expired session before the upload can become a guest play. */
export async function recordLivePlay(play: LivePlayReport) {
  if (!sessionCookie.get()) return guestPlay(play);

  const upload = await prepareCsrfRequest('/api/user/v1/history/plays:batch', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contract_version: 1,
      plays: [{ ...play, app_type: 2, offline: false, origin: 'live' }],
    }),
  });
  if (typeof upload !== 'function') return upload.status === 401 ? guestPlay(play) : upload.status;

  // A lost reply can mean the write committed. Replay the same body and
  // session-bound token so the User Service can deduplicate the play.
  const submit = async () => {
    const response = await upload();
    if (!response.ok) return response.status;
    const { results } = await response.json();
    switch (results[0].status) {
      case 'accepted':
      case 'duplicate':
        return 204;
      case 'rejected':
        return 422;
      default:
        return 502;
    }
  };
  const status = await submit().catch(() => 502);
  return status >= 500 ? submit() : status;
}
