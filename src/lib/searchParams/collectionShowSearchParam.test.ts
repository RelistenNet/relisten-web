import { describe, expect, it } from 'vitest';
import { collectionShowQuery, fromShowParam } from './collectionShowSearchParam';

describe('collection show params', () => {
  it('writes ids without their prefixes, as ?source= does', () => {
    const query = collectionShowQuery({
      show: 'show_0g4qvn2mw87jm6a9ppftbdc2j6',
      source: 'source_7bbw2e16a0h9ssczd3bwzgv1wp',
    });
    expect(query).toContain('show=0g4qvn2mw87jm6a9ppftbdc2j6');
    expect(query).toContain('source=7bbw2e16a0h9ssczd3bwzgv1wp');
    expect(query).not.toContain('show_');
  });

  it('reads either form back as the id, and nothing as none', () => {
    expect(fromShowParam('0g4qvn2mw87jm6a9ppftbdc2j6')).toBe('show_0g4qvn2mw87jm6a9ppftbdc2j6');
    expect(fromShowParam('show_0g4qvn2mw87jm6a9ppftbdc2j6')).toBe(
      'show_0g4qvn2mw87jm6a9ppftbdc2j6'
    );
    expect(fromShowParam('')).toBe('');
  });
});
