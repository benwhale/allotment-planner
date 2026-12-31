import { describe, expect, it } from 'vitest';
import { bedHistory, yearRows } from '@/domain/rotation';
import type { Bed, Planting } from '@/domain/types';
import { mustCrop, testBed, testPlanting, testRotation } from '@/test/growing';
import { blankAfter, blanksOf, pastOf } from './all-beds';
import { rememberedCrop } from './remembered';

const today = '2026-12-31';
const one = testBed('Bed 1');
const two = testBed('Bed 2');

const grew = (bed: Bed, cropId: string, year: number): Planting => ({
  ...testPlanting(bed.id, cropId, year),
  ...rememberedCrop(bed, mustCrop(cropId), year),
});

function past(beds: Bed[], ...plantings: Planting[]) {
  const rotations = new Map(
    beds.map(({ id }) => {
      const ctx = testRotation(plantings.filter((p) => p.bedId === id));
      return [id, { ctx, rows: yearRows(bedHistory(id, ctx, 2027), 2026) }];
    }),
  );
  return pastOf({ beds, trees: [], rotations, today });
}

describe('the last three seasons of every bed', () => {
  it('has each season with its crops, the newest first', () => {
    const [bed] = past([one], grew(one, 'potato', 2025), grew(one, 'onion', 2025));
    expect(bed?.seasons.map(({ year, crops }) => [year, crops.map((c) => c.cropId)])).toEqual([
      [2026, []],
      [2025, ['potato', 'onion']],
      [2024, []],
    ]);
  });

  it('asks about a bed that rests, and not about one that takes no part in the rotation', () => {
    const beds = (['annual', 'fallow', 'perennial', 'nursery'] as const).map((use) => ({
      ...testBed(use),
      use,
    }));
    expect(past(beds).map(({ bed }) => bed.name)).toEqual(['annual', 'fallow']);
  });

  it('knows which are blank, bed by bed', () => {
    const all = past([one, two], grew(one, 'potato', 2025), grew(two, 'onion', 2026));
    expect(blanksOf(all)).toEqual([
      { bedId: one.id, year: 2026 },
      { bedId: one.id, year: 2024 },
      { bedId: two.id, year: 2025 },
      { bedId: two.id, year: 2024 },
    ]);
  });

  it('goes on to the next blank one, and never back to what was passed over', () => {
    const all = past([one, two], grew(one, 'potato', 2025), grew(two, 'onion', 2026));
    expect(blankAfter(all, { bedId: one.id, year: 2026 })).toEqual({ bedId: one.id, year: 2024 });
    expect(blankAfter(all, { bedId: one.id, year: 2024 })).toEqual({ bedId: two.id, year: 2025 });
    expect(blankAfter(all, { bedId: two.id, year: 2024 })).toBeUndefined();
  });

  it('stays put when what it is about has just been filled in', () => {
    const all = past([one, two], grew(one, 'potato', 2026));
    expect(blankAfter(all, { bedId: one.id, year: 2026 })).toEqual({ bedId: one.id, year: 2025 });
  });
});
