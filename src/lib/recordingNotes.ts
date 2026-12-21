// How a tape was recorded, for its card: the published recording type, the
// labeled credits and signal chain, and an excerpt of the notes when the
// catalog has none of those. Ported from relisten-mobile's recording_notes.ts.

import type { RecordingDetails, RecordingType, Source, SourceLink } from '@/domain/types';
import { decodeEntities } from '@/lib/htmlEntities';

export type RecordingKind = 'SBD' | 'AUD' | 'Matrix' | 'FM';

export const RECORDING_KIND_LABEL: Record<RecordingKind, string> = {
  SBD: 'Soundboard',
  AUD: 'Audience recording',
  Matrix: 'Matrix',
  FM: 'FM broadcast',
};

type KindFields = Partial<Pick<Source, 'isSoundboard' | 'upstreamIdentifier'>>;

/** The published type wins. Without one, a matrix in the identifier, then the board flag. */
export function recordingKind(
  type: RecordingType | undefined,
  source: KindFields
): RecordingKind | undefined {
  if (type === 'unknown') return undefined;
  if (type) return type;
  // A matrix may also be flagged soundboard.
  if (/[.-](?:mtx|matrix)[.-]/i.test(source.upstreamIdentifier ?? '')) return 'Matrix';
  if (source.isSoundboard) return 'SBD';
  return undefined;
}

/** Upstream fills empty credits with "unknown" and the like. */
const present = (value?: string | null) => {
  const trimmed = value?.trim();
  return trimmed && !/^unknown\b/i.test(trimmed) ? trimmed : undefined;
};

// Notes mix HTML, literal newlines and plain-text signal chains.
export const plainText = (input: string) =>
  decodeEntities(
    input
      .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, '')
      .replace(/<\/?(?:br|p|div|li|tr|hr)\b[^>]*>/gi, '\n')
      .replace(/<[^>]+>/g, '')
  )
    .replace(/\u00a0/g, ' ')
    .trim();

const RIG_START =
  /^(?:source|lineage|taper|location|transfer|equipment|d?sbd|aud)\s*[:>]|^(?:recorded|taped|transferred) by\b|\b(?:soundboard|audience) (?:recording|restoration)\b/i;
/** A setlist, disc or divider ends the recording part of the notes. */
const RIG_END = /^(?:set\s*(?:list|one|two|[ivx]+|\d+)|disc\s+\w+|encore|0?1[. ]|[-=_*]{5})/i;
const EMAIL = /[<(]?[\w.+%-]+@[\w.-]+\.[a-z]{2,}[>)]?/gi;
const EXCERPT_LINES = 5;

/** Up to five lines of the notes, from where the recording is described to the setlist. */
function notesExcerpt(notes?: string) {
  if (!notes?.trim()) return undefined;
  const lines = plainText(notes)
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const start = Math.max(
    0,
    lines.findIndex((line) => RIG_START.test(line))
  );
  const excerpt: string[] = [];
  for (const line of lines.slice(start)) {
    if (RIG_END.test(line)) break;
    const cleaned = line.replace(EMAIL, '').trim();
    // A contact line left with only its label once the address is gone.
    if (cleaned && !/(?:^e-?mail|\bby):?$/i.test(cleaned)) excerpt.push(cleaned);
    if (excerpt.length === EXCERPT_LINES) break;
  }
  return excerpt.join('\n') || undefined;
}

export type RecordingPreview = {
  kind?: RecordingKind;
  /** Label and value, in card order. */
  fields: [label: string, value: string][];
  /** Only for a tape with none of the fields. */
  excerpt?: string;
};

type PreviewFields = KindFields &
  Partial<Pick<Source, 'taper' | 'transferrer' | 'source' | 'lineage' | 'taperNotes'>> & {
    recordingType?: RecordingType;
    recording?: RecordingDetails;
  };

export function recordingPreview(source: PreviewFields): RecordingPreview {
  const { recording } = source;
  const fields: RecordingPreview['fields'] = [];
  const add = (label: string, value?: string) => {
    // Upstream credits can carry HTML (`<b>flac16/48</b> Source Info: …`).
    const shown = present(value && plainText(value));
    if (shown) fields.push([label, shown]);
  };
  // Equipment and placement often repeat part of the published source chain.
  const chain = [source.source, source.lineage, recording?.equipment].join('\n').toLowerCase();
  const additional = (value?: string, within = chain) =>
    value && !within.includes(value.trim().toLowerCase()) ? value : undefined;

  add('Taper', source.taper);
  add('Transfer', source.transferrer);
  add('Source', source.source);
  add(
    'Equipment',
    additional(recording?.equipment, [source.source, source.lineage].join('\n').toLowerCase())
  );
  add('Position', additional(recording?.micPosition));
  add('Lineage', source.lineage);
  add('Mix', recording?.mix);

  return {
    kind: recordingKind(source.recordingType, source),
    fields,
    excerpt: fields.length ? undefined : notesExcerpt(source.taperNotes),
  };
}

const PROVIDER_NAME: Record<string, string> = {
  'archive.org': 'Archive.org',
  'phish.in': 'Phish.in',
};

export type RecordingLink = {
  url?: string;
  /** The site's name, for "View on …". */
  name?: string;
  /** The tape's upstream identifier, shown as the link's text. Phish.in's are internal. */
  identifier?: string;
  /** The link's text when there is no identifier. */
  label?: string;
};

/** Where the tape itself lives upstream, and what to call it. */
export function recordingLink(links: SourceLink[], upstreamIdentifier?: string): RecordingLink {
  const link = links.find((l) => l.forSource);
  const provider = link?.provider ?? link?.url?.match(/^https?:\/\/(?:www\.)?([^/]+)/i)?.[1];
  const identifier = provider === 'phish.in' ? undefined : present(upstreamIdentifier);
  return {
    url: link?.url,
    name: provider && (PROVIDER_NAME[provider] ?? provider),
    identifier,
    label: identifier || link?.label || link?.url,
  };
}
