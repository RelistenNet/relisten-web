import ky from 'ky';
import { SERVER_API_DOMAIN } from './constants';
import type { Show } from '@/types';

// The web routes still need v2/v3 recording IDs, slugs and ratings. Resolve
// their show UUIDs together before caching, including shows with no imported venue.
const query = `
  query ShowVenues($references: [CatalogGraphReferenceInput!]!) {
    resolve(references: $references) {
      id
      target {
        ... on Show {
          displayDate
          artistVenue { venue { name namePeriods { name validFrom validTo } } }
        }
      }
    }
  }
`;

type Venue = {
  name: string;
  namePeriods?: { name: string; validFrom: string | null; validTo: string | null }[];
};

type Resolution = {
  id: string;
  target: { displayDate: string; artistVenue: { venue: Venue } | null } | null;
};

function concertName(date: string, venue: Venue) {
  // A partial date can have 00 or XX components. Never infer a day from the timestamp.
  if (!/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(date)) return venue.name;
  return (
    venue.namePeriods?.find(
      ({ validFrom, validTo }) => (!validFrom || validFrom <= date) && (!validTo || date < validTo)
    )?.name ?? venue.name
  );
}

const MAX_REFERENCES = 500;

async function resolveBatch(ids: string[]): Promise<Resolution[]> {
  const references = ids.map((id) => ({ kind: 'SHOW', scheme: 'LEGACY_UUID', id }));
  try {
    const result = await ky
      .post(`${SERVER_API_DOMAIN}/api/v4/graphql`, {
        json: { query, variables: { references } },
        retry: 0,
        timeout: 2500,
      })
      .json<{ data?: { resolve: Resolution[] | null } }>();
    if (!result.data?.resolve) {
      console.warn('Show venue lookup returned no results');
      return [];
    }
    return result.data.resolve;
  } catch {
    // Keep the legacy labels for this batch even when the catalog is unavailable.
    console.warn('Show venue lookup failed');
  }
  return [];
}

export async function showVenueNames(shows: Pick<Show, 'uuid'>[]) {
  const ids = [...new Set(shows.flatMap((show) => (show.uuid ? [show.uuid] : [])))];
  const names = new Map<string, string>();
  for (let i = 0; i < ids.length; i += MAX_REFERENCES) {
    const batch = await resolveBatch(ids.slice(i, i + MAX_REFERENCES));
    for (const { id, target } of batch) {
      const venue = target?.artistVenue?.venue;
      if (target && venue) {
        names.set(id, concertName(target.displayDate, venue));
      }
    }
  }
  return names;
}

// Called on fresh API responses only. Copy the venue because shows from
// different eras may share it, including with the venue page itself.
export async function applyShowVenueNames(shows: Pick<Show, 'uuid' | 'venue'>[]) {
  const names = await showVenueNames(shows);
  for (const show of shows) {
    const name = show.uuid && names.get(show.uuid);
    if (name) {
      show.venue = { ...show.venue, name };
    }
  }
}
