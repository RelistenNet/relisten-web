import { describe, expect, it } from 'vitest';
import { isSameOriginPath } from './sessionSearchParams';

describe('isSameOriginPath', () => {
  it.each(['/', '/account', '/playlists/new', '/playlists?scope=mine&sort=-plays'])(
    'accepts %s',
    (path) => expect(isSameOriginPath(path)).toBe(true)
  );

  it.each([
    ['another origin', '//evil.example'],
    ['a backslash after the slash', '/\\evil.example'],
    ['a tab browsers strip to //', '/\t/evil.example'],
    ['a newline browsers strip to //', '/\n/evil.example'],
    ['a backslash anywhere', '/a\\b'],
    ['an absolute URL', 'https://evil.example/'],
    ['a scheme-relative URL without the slash', 'evil.example'],
    ['a fragment', '/account#x'],
    ['empty', ''],
  ])('rejects %s', (_case, path) => expect(isSameOriginPath(path)).toBe(false));
});
