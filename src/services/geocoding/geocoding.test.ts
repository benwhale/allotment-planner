import { expect, it, vi } from 'vitest';
import { searchPlaces } from '.';

const reply = (body: unknown, status = 200) =>
  vi.fn<typeof fetch>(async () => new Response(JSON.stringify(body), { status }));

it('asks for UK places and describes each one', async () => {
  const request = reply({
    results: [
      {
        id: 1,
        name: 'Madeup',
        latitude: 50.123456,
        longitude: -1.98764,
        elevation: 40,
        timezone: 'Europe/London',
        admin1: 'England',
        admin2: 'Madeupshire',
        country: 'United Kingdom',
      },
      { id: 2, name: 'Madeup', latitude: 51, longitude: 0 },
    ],
  });
  const places = await searchPlaces('  Madeup ', undefined, request);
  const url = new URL(String(request.mock.calls[0]?.[0]));
  expect(url.searchParams.get('name')).toBe('Madeup');
  expect(url.searchParams.get('countryCode')).toBe('GB');
  expect(places[0]).toEqual({
    id: 1,
    name: 'Madeup',
    detail: 'Madeupshire, England',
    location: {
      lat: 50.1235,
      lon: -1.9876,
      elevationM: 40,
      label: 'Madeup',
      timezone: 'Europe/London',
    },
  });
  expect(places[1]).toMatchObject({ detail: '', location: { timezone: 'Europe/London' } });
});

it('gives an empty list when nothing matches', async () => {
  expect(await searchPlaces('zzz', undefined, reply({ generationtime_ms: 0.1 }))).toEqual([]);
});

it('fails loudly when the service does', async () => {
  await expect(searchPlaces('x', undefined, reply({}, 429))).rejects.toThrow('429');
});
