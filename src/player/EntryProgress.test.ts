import { describe, expect, it } from 'vitest';
import { trimLanding } from './EntryProgress';

describe('trimLanding', () => {
  const TWENTY_MINUTES = 1200;

  it('lands on the playhead when it’s close', () => {
    expect(trimLanding(305, 300, TWENTY_MINUTES)).toBe(300);
    expect(trimLanding(400, 300, TWENTY_MINUTES)).toBe(400);
    expect(trimLanding(305, null, TWENTY_MINUTES)).toBe(305);
  });

  it('keeps the file’s edges over a playhead near them, so an end can always be cleared', () => {
    // Paused at 0:10: dragging the start to 0:00 clears it, not 0:10.
    expect(trimLanding(0, 10, TWENTY_MINUTES)).toBe(0);
    expect(trimLanding(TWENTY_MINUTES, TWENTY_MINUTES - 10, TWENTY_MINUTES)).toBe(TWENTY_MINUTES);
  });
});
