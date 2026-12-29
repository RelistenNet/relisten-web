// v4 resources → the app's domain types (src/domain/types.ts). Only these
// functions (and the other src/data modules) know what v4 looks like.
//
// v4 sends `null` for empty values; optional domain fields are `undefined`
// instead, so nulls become `undefined` here.

import { ArtistFeature, type ArtistFeatureName } from '@/api/generated/artistFeatures';
import { showDateRange } from '@/lib/showDate';
import { decodeEntities } from '@/lib/htmlEntities';
import type {
  ArtistResource,
  CollectionArtist as CollectionArtistResource,
  CollectionYear as CollectionYearResource,
  CuratedCollectionSummary,
  LinkResource,
  PopularityResource,
  ShowSummaryResource,
  SourceResource,
  SourceReviewResource,
  SourceSetResource,
  TrackResource,
  VenueResource,
  YearResource,
} from '@/api/generated/model';
import {
  RECORDING_TYPES,
  type Artist,
  type ArtistFeatures,
  type Collection,
  type CollectionArtist,
  type CollectionYear,
  type Popularity,
  type RecordingDetails,
  type RecordingType,
  type Source,
  type SourceLink,
  type SourceReview,
  type SourceSet,
  type Track,
  type TrackSong,
  type YearSummary,
} from '@/domain/types';

const opt = <T>(v: T | null | undefined): T | undefined => v ?? undefined;

const WINDOWS = ['48h', '7d', '30d'] as const;

/** The API types every window as present; the data can still omit one, so a missing window stays missing. */
export const toPopularity = (p: PopularityResource | null | undefined): Popularity | null => {
  if (!p) return null;
  const popularity: Popularity = { momentumScore: p.momentum_score, trendRatio: p.trend_ratio };
  if (p.windows) {
    const windows: NonNullable<Popularity['windows']> = {};
    for (const w of WINDOWS) {
      const data = p.windows[w] as PopularityResource['windows'][typeof w] | undefined;
      if (data) windows[w] = { plays: data.plays, hours: data.hours, hotScore: data.hot_score };
    }
    popularity.windows = windows;
  }
  return popularity;
};

// The domain's feature keys are the API's flag names, camel-cased. A flag added
// to the API (or one dropped from the domain type) fails this check.
type FeatureKey = Uncapitalize<ArtistFeatureName>;
const featureKeysMatch: [FeatureKey, keyof ArtistFeatures] extends [
  keyof ArtistFeatures,
  FeatureKey,
]
  ? true
  : never = true;
void featureKeysMatch;

const FEATURE_BITS = Object.entries(ArtistFeature).map(
  ([name, bit]) => [(name[0].toLowerCase() + name.slice(1)) as FeatureKey, BigInt(bit)] as const
);

/**
 * Decodes the `features` mask: a decimal-string u64, so BigInt (numbers lose
 * bits past 2^53). Unknown bits are ignored. Anything else, such as a
 * malformed mask or a response cached before the mask shipped, means no features.
 */
export const toFeatures = (mask: unknown): ArtistFeatures | undefined => {
  if (typeof mask !== 'string' || !/^(0|[1-9][0-9]*)$/.test(mask)) return undefined;
  const bits = BigInt(mask);
  const features = {} as ArtistFeatures;
  for (const [key, bit] of FEATURE_BITS) features[key] = (bits & bit) !== BigInt(0);
  return features;
};

/** Null for an artist without a slug: nothing can link to it. A missing name falls back to the slug. */
export const toArtist = (a: ArtistResource): Artist | null =>
  a.slug
    ? {
        id: a.id,
        slug: a.slug,
        name: a.name ?? a.slug,
        sortName: opt(a.sort_name),
        featured: a.featured,
        showCount: a.show_count,
        sourceCount: a.source_count,
        popularity: toPopularity(a.popularity),
        features: toFeatures(a.features),
      }
    : null;

/** Null for a year without its year: the years column can't link it. */
export const toYearSummary = (y: YearResource): YearSummary | null =>
  y.year
    ? {
        id: y.id,
        year: y.year,
        showCount: y.show_count,
        sourceCount: y.source_count,
        popularity: toPopularity(y.popularity),
      }
    : null;

/** "Ithaca, NY" for US venues, "London, GB" elsewhere. */
export const venueLocation = (v: VenueResource) =>
  [v.city, v.country === 'US' ? v.region : (v.region ?? v.country)].filter(Boolean).join(', ');

/**
 * A venue page's `?slug=` value. Canonical venues use their slug. Venues known
 * only from imported setlists use their id instead: their artist-specific slugs
 * can collide with canonical ones ("studio", "unknown").
 */
export const IMPORTED_VENUE_PREFIX = 'imported_venue_';

// One name must cover every possible concert date. valid_to is exclusive.
export function showVenueName(
  venue: Partial<Pick<VenueResource, 'name' | 'name_periods'>>,
  date: string | null | undefined
) {
  if (!date || !venue.name_periods?.length) return venue.name;
  const range = showDateRange(date);
  if (!range) return venue.name;

  const period = venue.name_periods.find(
    ({ valid_from, valid_to }) =>
      (!valid_from || valid_from <= range.first) && (!valid_to || range.last < valid_to)
  );
  return period?.name ?? venue.name;
}

/**
 * The show's venue. Prefers the canonical venue (artist_venue); falls back to
 * the imported one. `slug` is the venue page's slug (an imported venue's id when it has no canonical one).
 */
export const showVenue = (
  s: Pick<ShowSummaryResource, 'display_date' | 'artist_venue' | 'imported_venue'>
) => {
  const normalized = s.artist_venue?.venue;
  const imported = s.imported_venue;
  const id = normalized?.id ?? imported?.id;
  if (!id) return undefined;
  return {
    name: opt((normalized && showVenueName(normalized, s.display_date)) ?? imported?.name),
    location: normalized ? venueLocation(normalized) : opt(imported?.location),
    slug: normalized?.slug ?? imported?.id,
  };
};

/**
 * The songs a file plays (a segue file holds several), from its normalization.
 * Files that aren't songs (tuning, banter) have none.
 */
const trackSongs = (t: TrackResource): TrackSong[] => {
  const songs = new Map<string, TrackSong>();
  for (const part of t.normalization?.parts ?? []) {
    if (part.state === 'matched' && part.song && !songs.has(part.song.id)) {
      songs.set(part.song.id, { id: part.song.id, name: part.song.name ?? part.text ?? '' });
    }
  }
  return [...songs.values()];
};

// Only what the player and track lists read; md5s and set/artist ids aren't used.
export const toTrack = (t: TrackResource): Track => {
  const songs = trackSongs(t);
  return {
    id: t.id,
    sourceId: t.source_id,
    position: t.track_position,
    title: opt(t.title),
    slug: opt(t.slug),
    duration: opt(t.duration),
    mp3Url: t.mp3_url,
    flacUrl: t.flac_url,
    ...(songs.length && { songs }),
  };
};

const toSet = (s: SourceSetResource): SourceSet => ({
  id: s.id,
  index: s.index,
  name: opt(s.name),
  tracks: (s.tracks ?? []).map(toTrack),
});

const toLink = (l: LinkResource): SourceLink => ({
  url: opt(l.url),
  label: opt(l.label),
  provider: opt(l.provider),
  ...(l.for_reviews || l.for_ratings ? { forReviews: true as const } : {}),
  ...(l.for_source ? { forSource: true as const } : {}),
});

const isRecordingType = (type: string | null): type is RecordingType =>
  (RECORDING_TYPES as readonly (string | null)[]).includes(type);

/** An unrecognized type is left out, as if the tape weren't classified. */
const recording = (s: SourceResource): Pick<Source, 'recordingType' | 'recording'> => {
  const details = s.recording_details;
  const fields: RecordingDetails = {
    equipment: opt(details?.equipment),
    micPosition: opt(details?.mic_position),
    mix: opt(details?.mix),
  };
  const issues = (details?.issues ?? []).flatMap((issue) => {
    const description = issue.description?.trim();
    return description ? [{ kind: opt(issue.kind), description }] : [];
  });
  if (issues.length) fields.issues = issues;
  return {
    ...(isRecordingType(s.recording_type) && { recordingType: s.recording_type }),
    ...((fields.equipment || fields.micPosition || fields.mix || fields.issues) && {
      recording: fields,
    }),
  };
};

export const toSource = (s: SourceResource): Source => ({
  id: s.id,
  isSoundboard: s.is_soundboard,
  isRemaster: s.is_remaster,
  duration: s.duration,
  avgRating: s.avg_rating,
  avgRatingWeighted: s.avg_rating_weighted,
  numRatings: s.num_ratings,
  numReviews: s.num_reviews,
  upstreamIdentifier: opt(s.upstream_identifier),
  taper: opt(s.taper),
  transferrer: opt(s.transferrer),
  source: opt(s.source),
  lineage: opt(s.lineage),
  taperNotes: opt(s.taper_notes),
  ...recording(s),
  links: (s.links ?? []).map(toLink),
  sets: (s.sets ?? []).map(toSet),
});

/** Upstream reviews can carry HTML (links, line breaks, entities); the page shows plain text. */
const stripTags = (html: string) =>
  decodeEntities(html.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '')).trim();

/** Reviews with no text are dropped. A rating of 0 is upstream's "no rating". */
export const toSourceReviews = (reviews: SourceReviewResource[]): SourceReview[] =>
  reviews.flatMap((r) => {
    const body = stripTags(r.review ?? '');
    if (!body) return [];
    return [
      {
        id: r.id,
        rating: r.rating || undefined,
        title: (r.title && stripTags(r.title)) || undefined,
        body,
        author: (r.author && stripTags(r.author)) || undefined,
      },
    ];
  });

/** A collection needs its id and slug to be linked; one without isn't shown. */
export const toCollection = (c: CuratedCollectionSummary): Collection | null =>
  c.id && c.slug
    ? {
        id: c.id,
        slug: c.slug,
        name: c.name || c.slug,
        visibility: c.visibility ?? 'featured',
        description: opt(c.description) || undefined,
        links: (c.links ?? []).flatMap((l) => (l.url ? [{ label: opt(l.label), url: l.url }] : [])),
        showCount: c.show_count ?? 0,
        artistCount: c.artist_count ?? 0,
      }
    : null;

export const toCollectionYear = (y: CollectionYearResource): CollectionYear | null =>
  y.year
    ? { year: String(y.year), showCount: y.show_count ?? 0, artistCount: y.artist_count ?? 0 }
    : null;

export const toCollectionArtist = (a: CollectionArtistResource): CollectionArtist | null =>
  a.artist_id
    ? { artistId: a.artist_id, slug: opt(a.slug), name: opt(a.name), showCount: a.show_count ?? 0 }
    : null;
