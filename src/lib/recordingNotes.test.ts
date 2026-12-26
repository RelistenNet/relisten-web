import { describe, expect, it } from 'vitest';
import { notesFromRig, recordingKind, recordingLink, recordingPreview } from './recordingNotes';

describe('recordingKind', () => {
  it.each([
    ['AUD', 'AUD'],
    ['FM', 'FM'],
    ['Matrix', 'Matrix'],
    ['unknown', undefined],
  ] as const)('trusts the published type %s over the board flag', (type, kind) => {
    expect(recordingKind(type, { isSoundboard: true })).toBe(kind);
  });

  it('keeps a matrix distinct from a soundboard when the catalog has no type', () => {
    expect(
      recordingKind(undefined, { upstreamIdentifier: 'ph.mtx.flac16', isSoundboard: true })
    ).toBe('Matrix');
    expect(recordingKind(undefined, { isSoundboard: true })).toBe('SBD');
    expect(recordingKind(undefined, {})).toBeUndefined();
  });
});

describe('recordingPreview', () => {
  it('shows the mix only when it is published', () => {
    const source = { taper: 'Dan Haugh' };
    expect(
      recordingPreview({ ...source, recordingType: 'Matrix', recording: { mix: 'AUD Matrix' } })
        .fields
    ).toEqual([
      ['Taper', 'Dan Haugh'],
      ['Mix', 'AUD Matrix'],
    ]);
    expect(recordingPreview({ ...source, recordingType: 'Matrix' }).fields).toEqual([
      ['Taper', 'Dan Haugh'],
    ]);
  });

  it('shows distinct equipment and position without repeating the source chain', () => {
    expect(
      recordingPreview({
        source: 'SBD + AKG > Sony D8',
        recording: { equipment: 'AKG > Sony D8', micPosition: '8 ft stand', mix: 'Stereo matrix' },
      }).fields
    ).toEqual([
      ['Source', 'SBD + AKG > Sony D8'],
      ['Position', '8 ft stand'],
      ['Mix', 'Stereo matrix'],
    ]);
    expect(
      recordingPreview({ recording: { equipment: "Shure 57's, DFC", micPosition: 'DFC' } }).fields
    ).toEqual([['Equipment', "Shure 57's, DFC"]]);
  });

  it('reads HTML in a credit as text', () => {
    expect(recordingPreview({ source: '<b/>flac16/48 </b> FOB &gt; DAT' }).fields).toEqual([
      ['Source', 'flac16/48  FOB > DAT'],
    ]);
  });

  it('drops credits upstream filled in as unknown', () => {
    expect(recordingPreview({ taper: 'Unknown', lineage: 'DAT > CD' }).fields).toEqual([
      ['Lineage', 'DAT > CD'],
    ]);
  });
});

describe('notesFromRig', () => {
  it('drops the notes’ own heading', () => {
    expect(notesFromRig('Notes:\n\nThe speed fluctuated.')).toBe('The speed fluctuated.');
    expect(notesFromRig('Patched.\n\nNotes: thanks')).toBe('Patched.\n\nNotes: thanks');
  });

  it('starts where the notes describe the recording and keeps the rest', () => {
    const rig =
      'Source: Schoeps mk41v > MixPre6\nLocation: OTS, DFC\nRecorded and Transferred by phishrabbi';
    const setlist = 'Set One (91:17):\n01. Crowd/Intro';
    expect(notesFromRig('Phish\nMadison Square Garden\n\n' + rig + '\n' + setlist)).toBe(
      rig + '\n' + setlist
    );
  });

  it('reads HTML notes as text', () => {
    expect(
      notesFromRig('<p>Set 1: Tweezer &gt; Reba</p><b>source:</b>&nbsp;AKG460b&gt;D8 ots by JK')
    ).toBe('source: AKG460b>D8 ots by JK');
  });

  it('keeps all of notes that never describe the recording, without runs of blank lines', () => {
    expect(notesFromRig('Set 1: Scarlet > Fire\n\n\n\nEncore: U.S. Blues')).toBe(
      'Set 1: Scarlet > Fire\n\nEncore: U.S. Blues'
    );
  });

  it('has nothing for empty notes', () => {
    expect(notesFromRig('  <br/> ')).toBeUndefined();
    expect(notesFromRig(undefined)).toBeUndefined();
  });
});

describe('recordingLink', () => {
  it('names Archive.org and shows the identifier', () => {
    const url = 'https://archive.org/details/tape';
    expect(
      recordingLink(
        [
          { provider: 'archive.org', url, label: 'View on archive.org', forSource: true },
          { provider: 'phish.net', url: 'https://phish.net/setlists/', forReviews: true },
        ],
        'tape'
      )
    ).toEqual({ url, name: 'Archive.org', identifier: 'tape', label: 'tape' });
  });

  it("uses phish.in's label instead of its internal id", () => {
    const url = 'https://phish.in/2025-12-31';
    expect(recordingLink([{ url, label: 'View on phish.in', forSource: true }], '12345')).toEqual({
      url,
      name: 'Phish.in',
      identifier: undefined,
      label: 'View on phish.in',
    });
  });

  it('keeps the identifier without a link', () => {
    expect(recordingLink([], 'gd77.sbd.shnf')).toMatchObject({
      url: undefined,
      identifier: 'gd77.sbd.shnf',
    });
  });
});
