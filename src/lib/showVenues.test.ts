import { afterEach, expect, it, vi } from 'vitest';
import { applyShowVenueNames } from './showVenues';
import type { Show } from '@/types';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const venue = {
  name: 'MVP Arena',
  namePeriods: [
    { name: 'Knickerbocker Arena', validFrom: null, validTo: '1997-01-01' },
    { name: 'Pepsi Arena', validFrom: '1997-01-01', validTo: '2006-01-01' },
  ],
};

function resolved(id: string, displayDate: string) {
  return { id, target: { displayDate, artistVenue: { venue } } };
}

it('labels shows by UUID without renaming the shared venue or losing the imported location', async () => {
  const shared = { name: 'Imported Arena', location: 'Albany, NY' };
  const shows: Show[] = [
    { id: 1, uuid: 'before', venue: shared },
    { id: 2, uuid: 'boundary', venue: shared },
    { id: 3, uuid: 'partial' },
    { id: 4, uuid: 'gap' },
    { id: 5, uuid: 'unmatched', venue: shared },
  ];
  vi.stubGlobal('fetch', async () =>
    Response.json({
      data: {
        resolve: [
          resolved('boundary', '1997-01-01'),
          resolved('before', '1995-12-09'),
          resolved('partial', '1995-00-00'),
          resolved('gap', '2006-01-01'),
          { id: 'unmatched', target: null },
        ],
      },
    })
  );
  await applyShowVenueNames(shows);
  expect(shows.map((show) => show.venue?.name)).toEqual([
    'Knickerbocker Arena',
    'Pepsi Arena',
    'MVP Arena',
    'MVP Arena',
    'Imported Arena',
  ]);
  expect(shows[0].venue?.location).toBe('Albany, NY');
  expect(shared.name).toBe('Imported Arena');
});

it('keeps the failed batch readable and resolves shows beyond the 500-reference limit', async () => {
  const shows = Array.from({ length: 501 }, (_, id) => ({
    id,
    uuid: String(id),
    venue: { name: 'Imported' },
  }));
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.stubGlobal('fetch', async (request: Request) => {
    const { variables } = await request.json();
    if (variables.references.some((ref: { id: string }) => ref.id === '0'))
      return new Response(null, { status: 503 });
    return Response.json({ data: { resolve: [resolved('500', '1995-12-09')] } });
  });
  await applyShowVenueNames(shows);
  expect(shows[0].venue.name).toBe('Imported');
  expect(shows[500].venue.name).toBe('Knickerbocker Arena');
});
