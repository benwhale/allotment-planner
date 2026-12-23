import { expect, it } from 'vitest';
import { parseCoordinates, unnamedLocation } from './coordinates';

it('reads coordinates as they are usually pasted', () => {
  expect(parseCoordinates('50.12345678, -1.98')).toEqual({ lat: 50.1235, lon: -1.98 });
  expect(parseCoordinates(' 50.1° -1.9° ')).toEqual({ lat: 50.1, lon: -1.9 });
  for (const bad of ['', 'Madeup', '50.1', '95, 0', '50, 190', '50.1, -1.9, 3']) {
    expect(parseCoordinates(bad)).toBeNull();
  }
});

it('keeps UK time for a plot in Britain, whatever the phone says', () => {
  expect(unnamedLocation(50.5, -2, 'Asia/Tokyo').timezone).toBe('Europe/London');
  expect(unnamedLocation(-37, 175, 'Pacific/Auckland').timezone).toBe('Pacific/Auckland');
});
