import { describe, expect, it } from 'vitest';
import {
  bedsOf,
  crop,
  drafted,
  frost,
  inputFor,
  list,
  placements,
  plot,
  starterPlot,
  TODAY,
} from '../../test/drafting';
import { testBed } from '../../test/growing';
import { overlapFraction } from '../geometry';
import { usualPlants } from '../grow-list/numbers';
import { expectationOf, groundPeriod, statusOf } from '../schedule';
import { fitPlants, spacingOf } from '../spacing';
import { type Planting, PlantingSchema, type Shape } from '../types';
import { type Draft, plantingsOf } from '.';

/** The plantings of a draft, as they are once they are stored. */
const accepted = (draft: Draft): Planting[] =>
  placements(draft).flatMap((placement) =>
    plantingsOf(placement).map((row, i) => ({
      ...row,
      id: `${placement.item.id}-${i}`,
      createdAt: 0,
      updatedAt: 0,
      deletedAt: null,
      rev: 1,
      seed: 1,
    })),
  );

describe('using a draft', () => {
  const items = list(
    'potato-second-early',
    ['leek', { varietyId: 'musselburgh' }],
    'carrot',
    'calabrese',
    'garlic',
    ['lettuce-loose-leaf', { succession: true }],
    ['tomato', { varietyName: 'From next door' }],
    'winter-squash',
  );
  const input = inputFor(items, starterPlot());
  const draft = drafted(input);
  const rows = accepted(draft);

  it('makes plantings that can be stored, each of its crop on the list', () => {
    expect(draft.unplaced).toEqual([]);
    for (const row of rows) {
      expect(PlantingSchema.safeParse(row).error, row.id).toBeUndefined();
      expect(row.growItemId).toBe(row.cropId);
    }
    expect(new Set(rows.map((row) => row.cropId)).size).toBe(items.length);
    expect(rows.find((row) => row.cropId === 'leek')?.varietyId).toBe('musselburgh');
    expect(rows.find((row) => row.cropId === 'tomato')?.varietyName).toBe('From next door');
  });

  it('makes one for each sowing, on ground of its own', () => {
    const lettuces = rows.filter((row) => row.cropId === 'lettuce-loose-leaf');
    expect(lettuces.length).toBeGreaterThan(1);
    const [a, b] = lettuces;
    expect(overlapFraction(a?.region as Shape, b?.region as Shape)).toBe(0);
  });

  it('plans them at the times that the draft says, and not for longer', () => {
    for (const { placements } of draft.beds) {
      for (const placement of placements) {
        const { crop, variety, from, until } = placement;
        const [first, ...later] = plantingsOf(placement).map((row) => {
          const planting = { ...row, id: '', seed: 1 } as Planting;
          const ctx = { crop, variety, frost, today: TODAY };
          expect(statusOf(planting, TODAY, crop, variety), crop.id).toBe('planned');
          expect(expectationOf(planting, ctx).lapsed, crop.id).toBe(false);
          return groundPeriod(planting, ctx);
        });
        expect(first?.from, crop.id).toBe(from);
        for (const period of [first, ...later]) {
          expect(period?.until?.localeCompare(until), crop.id).toBeLessThanOrEqual(0);
        }
      }
    }
  });

  it.each([
    ['potato-second-early', false],
    // As a must it is no filler, so the leeks wait for it.
    ['turnip', true],
  ])('ends %s in time for the next crop', (cropId, succession) => {
    const lots = { amount: 'lots' as const };
    const both = list([cropId, { ...lots, succession, mustHave: true }], ['leek', lots]);
    const next = drafted(inputFor(both, plot({ beds: [testBed('Bed 1')] })));
    const [early, leeks] = placements(next);
    expect([early?.item.id, leeks?.item.id]).toEqual([cropId, 'leek']);
    const outBy = leeks?.from as string;
    expect(early?.outBy).toBe(outBy);
    expect(early?.harvest?.to.localeCompare(outBy)).toBeLessThanOrEqual(0);
    for (const row of accepted(next).filter((one) => one.cropId === cropId)) {
      const { firstHarvest, lastHarvest } = row.plan;
      expect(firstHarvest?.from.localeCompare(lastHarvest?.to ?? '')).toBe(-1);
      const ctx = { crop: crop(cropId), variety: undefined, frost, today: TODAY };
      expect(groundPeriod(row, ctx)?.until?.localeCompare(outBy)).toBeLessThanOrEqual(0);
    }
    // Only what was to stay longer is cut short.
    const [first] = early?.sowings ?? [];
    expect(first?.pinned.some(({ stage }) => stage === 'lastHarvest')).toBe(!succession);
  });

  it('takes the crops off the draft, and brings one back when its planting is deleted', () => {
    const { records } = input;
    const plantings = [...records.plantings, ...rows];
    const after = drafted(inputFor(items, { ...records, plantings }));
    expect([bedsOf(after), after.unplaced]).toEqual([{}, []]);
    const without = plantings.filter((row) => row.growItemId !== 'carrot');
    const again = drafted(inputFor(items, { ...records, plantings: without }));
    expect(Object.keys(bedsOf(again))).toEqual(['carrot']);
    // The ground of the others is theirs by now.
    expect(again.room).toBeLessThan(draft.room);
  });
});

it('has as many plants as were asked for, if there is room for them on their usual support', () => {
  const items = list('climbing-french-bean', 'runner-bean', 'pea', 'sweet-pea', 'leek');
  for (const row of accepted(drafted(inputFor(items, starterPlot())))) {
    const spacing = spacingOf(crop(row.cropId), row);
    const { rowDirectionDeg, region } = row;
    const { capacity } = fitPlants(region as Shape, spacing, row.layout, { rowDirectionDeg });
    const asked = usualPlants(crop(row.cropId), {}) ?? capacity;
    expect(row.plantCount, row.cropId).toBe(Math.min(asked, capacity));
  }
});
