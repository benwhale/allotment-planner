import { expect, it } from 'vitest';
import { parseCoordinates, unnamedLocation } from './coordinates';

it('reads coordinates as they are usually pasted', () => {
  expect(parseCoordinates('50.12345678, -1.98')).toEqual({ lat: 50.1235, lon: -1.98 });
  expect(parseCoordinates(' 50.1° -1.9° ')).toEqual({ lat: 50.1, lon: -1.9 });
  for (const same of [
    '50.10000° N, 1.90000° W',
    `50°06'00.0"N 1°54'00.0"W`,
    '50° 6′ 0″ N, 1° 54′ 0″ W',
    '(50.1, -1.9)',
    '50.1, −1.9',
    '50.1;-1.9',
    '1.9° W, 50.1° N',
    '-1.9, 50.1',
  ]) {
    expect(parseCoordinates(same), same).toEqual({ lat: 50.1, lon: -1.9 });
  }
  expect(parseCoordinates('37.1° S, 175.2° E')).toEqual({ lat: -37.1, lon: 175.2 });
  const bads = ['', 'Madeup', '50.1', '95, 0', '50, 190', '50.1, -1.9, 3', '50.1 N, 1.9 N', '501'];
  for (const bad of bads) {
    expect(parseCoordinates(bad)).toBeNull();
  }
});

it('keeps UK time for a plot in Britain, whatever the phone says', () => {
  expect(unnamedLocation(50.5, -2, 'Asia/Tokyo').timezone).toBe('Europe/London');
  expect(unnamedLocation(-37, 175, 'Pacific/Auckland').timezone).toBe('Pacific/Auckland');
});
