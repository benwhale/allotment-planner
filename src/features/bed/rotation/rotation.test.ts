import { describe, expect, it } from 'vitest';
import { bedHistory, checkPlanting, isOnlyAYear } from '@/domain/rotation';
import type { Planting } from '@/domain/types';
import { mustCrop, testBed, testPlanting, testRotation } from '@/test/growing';
import { cropsByGroup, isRemembered, pastSeasons, rememberedCrop, toldApart } from './remembered';

const bed = testBed('Bed 3');
const context = (...plantings: Planting[]) => testRotation(plantings);
const inYear = (cropId: string, year: number) =>
  testPlanting(bed.id, cropId, year, {
    actual: { sowDirect: `${year}-04-10`, clear: `${year}-09-10` },
  });
const historyOf = (...plantings: Planting[]) => bedHistory(bed.id, context(...plantings), 2027);

describe('what grew before the app', () => {
  it('can be added for the last four seasons that are over', () => {
    expect(pastSeasons('2026-10-30')).toEqual([2025, 2024, 2023, 2022]);
    expect(pastSeasons('2026-10-31')).toEqual([2026, 2025, 2024, 2023]);
  });

  it('counts in the rotation for the year it was, and for no other', () => {
    const potatoes = rememberedCrop(bed, mustCrop('potato'), 2025);
    const row = { ...testPlanting(bed.id, 'potato', 2025), ...potatoes };
    expect(historyOf(row).map((h) => [h.year, h.groups])).toEqual([[2025, ['solanaceae']]]);

    const planned = testPlanting(bed.id, 'tomato', 2027, {
      plan: { plantOut: { from: '2027-06-01', to: '2027-06-10' } },
    });
    expect(checkPlanting(planned, context(row, planned))).toMatchObject({
      level: 'caution',
      lastYear: 2025,
    });
  });

  it('has no day that anyone gave, as soon as its season can be chosen', () => {
    for (const today of ['2026-10-05', '2026-10-31', '2027-01-01']) {
      const [latest = 0] = pastSeasons(today);
      const onions = rememberedCrop(bed, mustCrop('onion'), latest);
      expect(isOnlyAYear(onions), today).toBe(true);
      expect(onions.actual.clear && onions.actual.clear <= today, today).toBe(true);
    }
  });

  it('is told apart from a crop with a story of its own', () => {
    expect(isRemembered(rememberedCrop(bed, mustCrop('onion'), 2025))).toBe(true);
    expect(isRemembered(inYear('onion', 2025))).toBe(false);
    expect(isRemembered(testPlanting(bed.id, 'onion', 2027))).toBe(false);
  });

  it('leaves a crop that stood over winter in the season that the history has it in', () => {
    const broccoli = testPlanting(bed.id, 'purple-sprouting-broccoli', 2026, {
      actual: { plantOut: '2025-06-10', clear: '2026-04-20' },
    });
    const potatoes = {
      ...testPlanting(bed.id, 'potato', 2025),
      ...rememberedCrop(bed, mustCrop('potato'), 2025),
    };
    const failed = testPlanting(bed.id, 'carrot', 2025, {
      actual: { sowDirect: '2025-04-10', clear: '2025-04-30' },
      failed: true,
    });
    const plantings = [broccoli, potatoes, failed];
    const history = historyOf(...plantings);
    const inSeason = (year: number) => {
      const grew = history.find((h) => h.year === year)?.crops ?? [];
      const { remembered, others } = toldApart(grew, plantings, year);
      return [[...remembered.keys()], others.map((crop) => crop.cropId)];
    };
    expect(inSeason(2025)).toEqual([['potato'], ['purple-sprouting-broccoli']]);
    expect(inSeason(2026)).toEqual([[], []]);
  });

  it('is picked from crops by family, without those that stay put', () => {
    const crops = ['tomato', 'rhubarb', 'potato', 'mustard', 'cabbage'].map(mustCrop);
    const groups = cropsByGroup(crops).map(({ group, crops }) => [group, crops.map((c) => c.id)]);
    expect(groups).toEqual([
      ['brassica', ['cabbage', 'mustard']],
      ['solanaceae', ['potato', 'tomato']],
    ]);
  });
});
