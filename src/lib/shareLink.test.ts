import { describe, expect, it } from 'vitest';
import { playlistStartSearchParams } from './searchParams/playlistStartSearchParams';
import { publicCodeOf, shareLinkHref } from './shareLink';

// The QR code (built on the server) and the shared URL (built on the client)
// both come from shareLinkHref; the playlist page reads its query back.
describe('shareLinkHref', () => {
  const moment = {
    artistSlug: 'grateful-dead',
    date: '1977-05-08',
    trackSlug: 'el-paso',
    sourceId: 'source_0a3mep6rf196534vzn2xhthjgn',
    t: 252.9,
  };
  const CODE = '7e86bc10ba36ef27286ee5f8806f0c7e';
  const ENTRY = 'playlist_entry_01jeg00000e008000000000006';

  it('links the track at the whole second, naming its tape unless it is the top one', () => {
    expect(shareLinkHref(moment)).toBe(
      '/grateful-dead/1977/05/08/el-paso?source=0a3mep6rf196534vzn2xhthjgn&t=4m12s'
    );
    expect(shareLinkHref({ ...moment, topTape: true })).toBe(
      '/grateful-dead/1977/05/08/el-paso?t=4m12s'
    );
  });

  it('links a published playlist at its entry, which the playlist page reads back', () => {
    const link = shareLinkHref({ ...moment, playlist: { code: CODE, entry: ENTRY } });
    expect(link).toBe(`/playlists/${CODE}?entry=01jeg00000e008000000000006&t=4m12s`);
    const query = new URL(link, 'https://relisten.net').searchParams;
    expect(playlistStartSearchParams.parse(query)).toEqual({ entry: ENTRY, t: 252 });
  });
});

describe('the ?t= codec', () => {
  it('starts from the beginning for anything that is not a real moment', () => {
    for (const t of ['1e309', '1e308', '90000', '-5', 'abc', 'NaN', 'Infinity']) {
      expect(playlistStartSearchParams.parse({ t }).t).toBe(0);
    }
    expect(playlistStartSearchParams.parse({ t: '90' }).t).toBe(90);
    expect(playlistStartSearchParams.parse({ t: '3h2m' }).t).toBe(10920);
  });
});

describe('publicCodeOf', () => {
  it('finds a share code, never a creator’s own playlist id', () => {
    const code = '7e86bc10ba36ef27286ee5f8806f0c7e';
    expect(publicCodeOf(`/playlists/${code}`)).toBe(code);
    expect(publicCodeOf(`/playlists/${code}?text=compact`)).toBe(code);
    expect(publicCodeOf('/playlists/01m7tyqs5cep4vgwpf7m05ket2')).toBeUndefined();
    expect(publicCodeOf('/grateful-dead/1977/05/08')).toBeUndefined();
    expect(publicCodeOf(undefined)).toBeUndefined();
  });
});
