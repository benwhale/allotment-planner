import { describe, expect, it } from 'vitest';
import type { ClimateStats, FrostSettings } from '@/domain/types';
import { frostBands } from '@/services/weather';
import { frostWords } from './frost';

/** Frosts of the past years, as days of the year. */
const seen = (
  lastFrostDoy: ClimateStats['lastFrostDoy'],
  firstFrostDoy: ClimateStats['firstFrostDoy'],
): ClimateStats => ({
  key: 'place',
  computedAt: 0,
  years: lastFrostDoy.length,
  lastFrostDoy,
  firstFrostDoy,
  lastGrassFrostDoy: lastFrostDoy,
});
const usual = seen([90, 100, 110, 120, 130], [290, 295, 300, 305, 310]);
const said = (...args: Parameters<typeof frostBands>) =>
  frostBands(...args).map(({ risk, window }) => [risk, window.from.slice(5), window.to.slice(5)]);

describe('frost along the year', () => {
  it('is usual in half of the years, and may come in one of ten', () => {
    expect(said(usual, undefined, 2027)).toEqual([
      ['usual', '01-01', '04-20'],
      ['may', '04-21', '05-06'],
      ['may', '10-05', '10-26'],
      ['usual', '10-27', '12-31'],
    ]);
    // A hollow has it for longer at both ends.
    const [spring, , , autumn] = said(usual, { microclimate: 'frost-pocket' }, 2027);
    expect([spring, autumn]).toEqual([
      ['usual', '01-01', '05-02'],
      ['usual', '10-15', '12-31'],
    ]);
  });

  it('leaves out what most years do not have', () => {
    expect(said(seen([null, null, null, 30, 40], [null, null, null]), undefined, 2027)).toEqual([
      ['may', '01-02', '02-05'],
    ]);
  });

  it('is left out as long as nothing is known of the place', () => {
    expect(frostBands(null, undefined, 2027)).toEqual([]);
    expect(frostBands(undefined, { microclimate: 'frost-pocket' }, 2027)).toEqual([]);
  });

  it('goes by the dates that somebody gave, before anything else is known', () => {
    const own = (override: FrostSettings['override']): FrostSettings => ({
      microclimate: 'average',
      ...(override && { override }),
    });
    const spring = said(null, own({ lastFrost: '05-01' }), 2027);
    expect(spring).toEqual([
      ['usual', '01-01', '04-25'],
      ['may', '04-26', '05-01'],
    ]);
    expect(said(null, own({ firstFrost: '10-20' }), 2027)).toEqual([['usual', '10-20', '12-31']]);
  });

  it('is said of a day that is in one of them', () => {
    const bands = frostBands(usual, undefined, 2027);
    const words = ['2027-04-20', '2027-05-06', '2027-05-07', '2027-10-20', '2027-12-31'].map(
      (day) => frostWords(day, bands),
    );
    expect(words).toEqual([
      'Frost is likely.',
      'Frost may still come.',
      null,
      'Frost may come early.',
      'Frost is likely.',
    ]);
  });
});
