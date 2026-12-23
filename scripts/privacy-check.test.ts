import { describe, expect, it } from 'vitest';
import { parseDenylist, scanText } from './privacy-check.mjs';

const rules = (file: string, text: string, deny: string[] = []) =>
  scanText(file, text, deny).map((f) => f.rule);

describe('privacy check', () => {
  it('flags coordinates in source files', () => {
    expect(rules('src/a.ts', 'const p = [52.1234, -1.5678];')).toEqual(['looks like coordinates']);
    expect(rules('src/a.ts', '{ "latitude": 52.1234 }')).toEqual(['looks like coordinates']);
    expect(rules('src/a.ts', 'lon = -1.5678')).toEqual(['looks like coordinates']);
  });

  it('leaves ordinary numbers alone', () => {
    expect(rules('src/a.ts', 'translate(12.345, 6.789) scale(1.005)')).toEqual([]);
    expect(rules('src/a.ts', 'lat: Math.round(x), rate: 0.0625')).toEqual([]);
  });

  it('allows made-up places in tests and fixtures', () => {
    expect(rules('src/weather.test.ts', 'lat: 52.1234')).toEqual([]);
    expect(rules('src/services/fixtures/a.json', '"latitude": 52.1234')).toEqual([]);
  });

  it('flags postcodes', () => {
    expect(rules('README.md', 'Plot at ZZ9 9ZZ')).toEqual(['looks like a postcode']);
  });

  it('flags denylisted terms anywhere, without repeating them', () => {
    const deny = parseDenylist('Nowhere Lane\n Madeup ,ab');
    expect(deny).toEqual(['nowhere lane', 'madeup']);
    expect(rules('src/a.test.ts', 'at NOWHERE LANE today', deny)).toEqual(['denylisted term 1']);
  });
});
