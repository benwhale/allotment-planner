import { describe, expect, it } from 'vitest';
import { bedHistory, checkPlanting, isOnlyAYear, type RotationContext } from '@/domain/rotation';
import type { Planting } from '@/domain/types';
import { mustCrop, testBed, testCrops, testPlanting } from '@/test/growing';
import { cropsByGroup, isRemembered, pastSeasons, rememberedCrop } from './remembered';
import { nounList } from './words';
import { groupsToWait, yearRows } from './years';

const bed = testBed('Bed 3');
const context = (...plantings: Planting[]): RotationContext => ({ plantings, crops: testCrops });
const inYear = (cropId: string, year: number) =>
  testPlanting(bed.id, cropId, year, {
    actual: { sowDirect: `${year}-04-10`, clear: `${year}-09-10` },
  });
const historyOf = (...plantings: Planting[]) => bedHistory(bed.id, context(...plantings), 2027);

describe('the years of a bed', () => {
  it('run from the first one on record to this one, with the gaps in them', () => {
    const rows = yearRows(historyOf(inYear('carrot', 2025), inYear('potato', 2023)), 2026);
    expect(rows.map(({ year, groups }) => [year, groups.map((g) => g.group)])).toEqual([
      [2026, []],
      [2025, ['umbellifer']],
      [2024, []],
      [2023, ['solanaceae']],
    ]);
  });

  it('are the last five, and next year once something is planned for it', () => {
    const rows = yearRows(historyOf(inYear('carrot', 2019), inYear('leek', 2027)), 2026);
    expect(rows.map((r) => r.year)).toEqual([2027, 2026, 2025, 2024, 2023, 2022]);
  });

  it('are none when nothing is known', () => {
    expect(yearRows([], 2026)).toEqual([]);
  });

  it('put two crops of a family under one letter', () => {
    const [row] = yearRows(historyOf(inYear('onion', 2026), inYear('leek', 2026)), 2026);
    expect(row?.groups).toHaveLength(1);
    expect(row?.groups[0]?.crops.map((c) => c.cropId)).toEqual(['onion', 'leek']);
  });
});

describe('what to leave out for now', () => {
  const history = historyOf(
    inYear('carrot', 2026),
    inYear('potato', 2025),
    inYear('broad-bean', 2025),
    inYear('leek', 2024),
    inYear('lettuce', 2026),
  );
  const [carrots, potatoes, leeks, beans] = [
    { group: 'umbellifer', backIn: 2029 },
    { group: 'solanaceae', backIn: 2028 },
    { group: 'allium', backIn: 2027 },
    { group: 'legume', backIn: 2027 },
  ];

  it('is every family that has not been away for long enough', () => {
    expect(groupsToWait(history, '2026-06-15')).toEqual([carrots, potatoes, leeks, beans]);
  });

  it('goes by the next season once it is too late to plant for this one', () => {
    expect(groupsToWait(history, '2026-08-31')).toHaveLength(4);
    expect(groupsToWait(history, '2026-09-01')).toEqual([carrots, potatoes]);
  });

  it('is the same after New Year, while that season is planned and sown', () => {
    for (const day of ['2026-12-31', '2027-01-01', '2027-03-15', '2027-08-31']) {
      expect(groupsToWait(history, day), day).toEqual([carrots, potatoes]);
    }
  });

  it('does not count what is only planned', () => {
    const planned = historyOf(inYear('carrot', 2027));
    expect(groupsToWait(planned, '2027-01-10')).toEqual([]);
    expect(groupsToWait(planned, '2027-04-10')).toEqual([{ group: 'umbellifer', backIn: 2030 }]);
  });
});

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

  it('is picked from crops by family, without those that stay put', () => {
    const crops = ['tomato', 'rhubarb', 'potato', 'mustard', 'cabbage'].map(mustCrop);
    const groups = cropsByGroup(crops).map(({ group, crops }) => [group, crops.map((c) => c.id)]);
    expect(groups).toEqual([
      ['brassica', ['cabbage', 'mustard']],
      ['solanaceae', ['potato', 'tomato']],
    ]);
  });
});

it('names crops as they read in a sentence, each once', () => {
  const names = ['Carrot', 'Lettuce, hearting', 'Carrot'].map((name) => ({ name }));
  expect(nounList(names)).toBe('carrots and hearting lettuce');
});
