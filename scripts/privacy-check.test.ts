import { describe, expect, it } from 'vitest';
import { parseDenylist, scanText } from './privacy-check.mjs';

const rules = (file: string, text: string, deny: string[] = []) =>
  scanText(file, text, deny).map((f) => f.rule);

describe('privacy check', () => {
  it.each([
    ['a pair', 'const p = [52.1234, -1.5678];'],
    ['a longitude-first pair', 'coordinates: [-1.5678, 52.1234]'],
    ['a pair split over lines', 'const p = [\n  52.1234,\n  -1.5678,\n];'],
    ['a quoted pair', "['52.1234', '-1.5678']"],
    ['a JSON name', '{ "latitude": 52.1234 }'],
    ['an assignment', 'lon = -1.5678'],
    ['a two-decimal query string', 'latitude=52.12&longitude=-1.57'],
    ['a prefixed name', 'const plotLat = 52.12;'],
    ['a snake-case name', 'home_lng: -1.57'],
  ])('flags %s', (_, text) => {
    expect(new Set(rules('src/a.ts', text))).toEqual(new Set(['looks like coordinates']));
  });

  it('reports the line where a match starts', () => {
    expect(scanText('src/a.ts', 'a\nb\nlat: 52.12')).toEqual([
      { line: 3, rule: 'looks like coordinates' },
    ]);
  });

  it('leaves ordinary numbers alone', () => {
    expect(rules('src/a.ts', 'translate(12.345, 6.789) scale(1.005)')).toEqual([]);
    expect(rules('src/a.ts', 'lat: Math.round(x), flat: 0.0625, translation: 1.25')).toEqual([]);
  });

  it('allows made-up places in tests and fixtures', () => {
    expect(rules('src/weather.test.ts', 'lat: 52.1234')).toEqual([]);
    expect(rules('src/services/fixtures/a.json', '"latitude": 52.1234')).toEqual([]);
  });

  it('flags postcodes', () => {
    for (const text of ['Plot at ZZ9 9ZZ', 'Plot at ZZ99ZZ', 'plot at zz9 9zz']) {
      expect(rules('README.md', text)).toEqual(['looks like a postcode']);
    }
    expect(rules('README.md', '#8a6a45 378f10ba8adf M4 10 5')).toEqual([]);
  });

  it('flags denylisted terms anywhere, without repeating them', () => {
    const deny = parseDenylist('Nowhere Lane\n Madeup ,ab');
    expect(deny).toEqual(['nowhere lane', 'madeup']);
    expect(rules('src/a.test.ts', 'at NOWHERE LANE today', deny)).toEqual(['denylisted term 1']);
  });
});
