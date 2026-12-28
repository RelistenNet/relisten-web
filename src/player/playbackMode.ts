import type { GaplessOptions } from 'gapless';
import { z } from 'zod/v4';
import { readStorage, writeStorage } from '@/lib/browserStorage';

/** Gapless's playback method (its type isn't exported by name; this is the same type). */
type PlaybackMethod = NonNullable<GaplessOptions['playbackMethod']>;

/**
 * How the player plays. `auto`: gapless (its STREAMING method: MP3s decode onto Web
 * Audio as they download), preloading the next track. `preload-2`: the same,
 * preloading 2. `no-gapless`: HTML5 only, nothing preloaded. Phones use HTML5
 * either way (their browsers suspend Web Audio in the background), preloading as
 * the mode says, unless `forceGaplessOnMobile`. A saved `streaming` (the setting before STREAMING was
 * gapless's default) reads as `auto`.
 */
const PlaybackSettingsSchema = z.object({
  mode: z.enum(['auto', 'preload-2', 'no-gapless']).catch('auto'),
  forceGaplessOnMobile: z.boolean().catch(false),
});

export type PlaybackSettings = z.infer<typeof PlaybackSettingsSchema>;
export type PlaybackMode = PlaybackSettings['mode'];

const KEY = 'playbackSettings';

/**
 * The saved settings. Each field falls back to its default on its own, so one
 * stale or unknown value doesn't reset the rest; missing or unreadable storage
 * gives all defaults.
 */
export function savedPlaybackSettings(): PlaybackSettings {
  let raw: unknown = {};
  try {
    raw = JSON.parse(readStorage(KEY) ?? '{}');
  } catch {
    // Not JSON: defaults.
  }
  const parsed = PlaybackSettingsSchema.safeParse(raw);
  return parsed.success ? parsed.data : PlaybackSettingsSchema.parse({});
}

export function savePlaybackSettings(settings: PlaybackSettings): void {
  writeStorage(KEY, JSON.stringify(settings));
}

let atLoad: PlaybackSettings | undefined;

/**
 * The settings this page's player runs with, read once: gapless fixes its playback
 * method when its queue is created, so a change applies on the next page load.
 */
export function playbackSettingsAtLoad(): PlaybackSettings {
  return (atLoad ??= savedPlaybackSettings());
}

/** A phone or tablet: touch first, no hover. Browser only. */
export function isMobileDevice(): boolean {
  return (
    window.matchMedia?.('(pointer: coarse)')?.matches ||
    (navigator.maxTouchPoints > 0 && window.matchMedia?.('(hover: none)')?.matches) ||
    /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)
  );
}

/** Gapless's playback method: HTML5 only for `no-gapless`, and on phones unless forced. */
export function playbackMethodFor(settings: PlaybackSettings, mobile: boolean): PlaybackMethod {
  if (settings.mode === 'no-gapless' || (mobile && !settings.forceGaplessOnMobile)) {
    return 'HTML5_ONLY';
  }
  return 'STREAMING';
}

/** Tracks to preload ahead once playing. */
export function preloadTracksFor(settings: PlaybackSettings): number {
  return settings.mode === 'no-gapless' ? 0 : settings.mode === 'preload-2' ? 2 : 1;
}
