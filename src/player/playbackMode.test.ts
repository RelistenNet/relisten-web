import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { playbackMethodFor, savedPlaybackSettings, savePlaybackSettings } from './playbackMode';

let store: Map<string, string>;

beforeEach(() => {
  store = new Map();
  vi.stubGlobal('window', {
    localStorage: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
    },
  });
});
afterEach(() => vi.unstubAllGlobals());

describe('savedPlaybackSettings', () => {
  it('round-trips what was saved', () => {
    savePlaybackSettings({ mode: 'preload-2', forceGaplessOnMobile: true });
    expect(savedPlaybackSettings()).toEqual({ mode: 'preload-2', forceGaplessOnMobile: true });
  });

  it('falls back per field, keeping the valid ones', () => {
    store.set(
      'playbackSettings',
      JSON.stringify({ mode: 'renamed-mode', forceGaplessOnMobile: true })
    );
    expect(savedPlaybackSettings()).toEqual({ mode: 'auto', forceGaplessOnMobile: true });
  });

  it('reads the retired Streaming setting as Auto (now the same method)', () => {
    store.set('playbackSettings', JSON.stringify({ mode: 'streaming' }));
    expect(savedPlaybackSettings().mode).toBe('auto');
  });

  it.each([
    ['nothing saved', undefined],
    ['not JSON', '{oops'],
    ['not an object', '"auto"'],
    ['null', 'null'],
  ])('gives the defaults for %s', (_, raw) => {
    if (raw !== undefined) store.set('playbackSettings', raw);
    expect(savedPlaybackSettings()).toEqual({ mode: 'auto', forceGaplessOnMobile: false });
  });
});

describe('playbackMethodFor', () => {
  it.each([
    ['auto', false, false, 'STREAMING'],
    ['preload-2', false, false, 'STREAMING'],
    ['no-gapless', false, false, 'HTML5_ONLY'],
    ['auto', true, false, 'HTML5_ONLY'],
    ['auto', true, true, 'STREAMING'],
    ['no-gapless', true, true, 'HTML5_ONLY'],
  ] as const)('%s, mobile %s, forced %s: %s', (mode, mobile, forceGaplessOnMobile, method) => {
    expect(playbackMethodFor({ mode, forceGaplessOnMobile }, mobile)).toBe(method);
  });
});
