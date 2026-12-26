import { describe, expect, it } from 'vitest';
import type { Plot } from '../types';
import type { BedWater, PlantingWater } from './bed-water';
import { isUrgentServed, planRound } from './round';

const CAN: Plot['defaults'] = {
  soil: 'loam',
  wateringMethod: 'can',
  canLitres: 10,
  hoseLitresPerMin: 12,
};

let serial = 0;
/** A planting that asks for so many litres, at its turn. */
function wants(needLitres: number, turn: number, over: Partial<PlantingWater> = {}): PlantingWater {
  serial += 1;
  return {
    plantingId: `planting-${serial}`,
    cropId: 'lettuce',
    state: 'today',
    dryness: 1.2,
    daysUntilWater: 0,
    young: null,
    leaveDry: null,
    priority: { rank: 'next', because: null },
    turn,
    served: null,
    areaM2: needLitres / 25,
    wetted: 1,
    needLitres,
    ...over,
  };
}
const bed = (bedId: string, ...plantings: PlantingWater[]) => ({ bedId, plantings }) as BedWater;

/** The plan as 'bed cans', in order. A part says how many a good soak would take. */
const told = (...args: Parameters<typeof planRound>) =>
  planRound(...args).stops.map(
    ({ bed: { bedId }, units, soakUnits }) =>
      `${bedId} ${units}${soakUnits ? ` of ${soakUnits}` : ''}`,
  );

describe('planRound', () => {
  const beds = [
    bed('beans', wants(60, 1)),
    bed('rhubarb', wants(90, 2)),
    bed('salad', wants(30, 0), wants(40, 1)),
    bed('courgettes', wants(20, 0)),
  ];

  it('takes everything, what cannot wait first, with one stop for each bed', () => {
    const all = planRound(beds, CAN);
    expect(told(beds, CAN)).toEqual(['courgettes 2', 'salad 7', 'beans 6', 'rhubarb 9']);
    expect(all).toMatchObject({ units: 24, litres: 240, next: [] });
    expect(all.stops.every(({ choice }) => choice.kind === 'soak')).toBe(true);
  });

  it('knows how many it takes for what cannot wait, and they go that far', () => {
    const { urgentUnits, stops } = planRound(beds, CAN, planRound(beds, CAN).urgentUnits);
    expect(urgentUnits).toBe(5);
    expect(stops.flatMap(({ plantings }) => plantings.map(({ turn }) => turn))).toEqual([0, 0]);
    expect(planRound([bed('beans', wants(60, 1))], CAN).urgentUnits).toBe(0);
  });

  it('gives what there is to what needs it most, and the last bed what is left', () => {
    expect(told(beds, CAN, 3)).toEqual(['courgettes 2', 'salad 1 of 3']);
    expect(told(beds, CAN, 5)).toEqual(['courgettes 2', 'salad 3']);
    expect(told(beds, CAN, 12)).toEqual(['courgettes 2', 'salad 7', 'beans 3 of 6']);
    for (const most of [1, 5, 12, 20, 24, 50]) {
      const { units, litres } = planRound(beds, CAN, most);
      expect(units).toBe(Math.min(most, 24));
      expect(litres).toBe(units * 10);
    }
    expect(planRound(beds, CAN, 0)).toMatchObject({ stops: [], units: 0, litres: 0 });
  });

  it('says where something still goes without, in the order of their turns', () => {
    const next = (most: number) => planRound(beds, CAN, most).next.map(({ bedId }) => bedId);
    expect(next(5)).toEqual(['salad', 'beans', 'rhubarb']);
    // The salad has had all that it asks for, and the beans a part of it.
    expect(next(12)).toEqual(['beans', 'rhubarb']);
    expect(next(0)).toEqual(['courgettes', 'salad', 'beans', 'rhubarb']);
  });

  it('writes down a good soak only where everything that asks gets one', () => {
    const choices = (most: number) => planRound(beds, CAN, most).stops.map(({ choice }) => choice);
    expect(choices(5)).toEqual([{ kind: 'soak' }, { kind: 'cans', cans: 3 }]);
    expect(choices(12).at(-1)).toEqual({ kind: 'cans', cans: 3 });
    const salad = planRound(beds, CAN, 5).stops[1];
    expect(salad?.plantings).toEqual([beds[2]?.plantings[0]]);
    expect(salad?.soakUnits).toBeNull();
  });

  it('within a turn takes the new, then the driest, then the smallest', () => {
    const soon = { state: 'soon', daysUntilWater: 1 } as const;
    const turn = [
      bed('big', wants(80, 0)),
      bed('tomorrow', wants(10, 0, soon)),
      bed('small', wants(20, 0)),
      bed('new', wants(90, 0, { ...soon, young: 'planted' })),
      bed('never', wants(5, 0, { daysUntilWater: null })),
    ];
    expect(planRound(turn, CAN).stops.map((stop) => stop.bed.bedId)).toEqual([
      'new',
      'small',
      'big',
      'tomorrow',
      'never',
    ]);
  });

  it('keeps to that order while the cans go round', () => {
    const seeds = wants(14, 0, { priority: { rank: 'first', because: 'sown' }, young: 'sown' });
    const cabbages = wants(63, 1);
    const kale = bed('kale', wants(60, 1));
    const names = (...at: PlantingWater[]) =>
      planRound([bed('mixed', ...at), kale], CAN).stops.map((stop) => stop.bed.bedId);
    expect(names(seeds, cabbages)).toEqual(['mixed', 'kale']);
    // Two cans were more than the seeds asked for, so the cabbages have had a drop already.
    expect(names(cabbages)).toEqual(['kale', 'mixed']);
    expect(names({ ...cabbages, needLitres: 57 })).toEqual(['kale', 'mixed']);
  });

  it('counts in minutes with a hose', () => {
    const hose = { ...CAN, wateringMethod: 'hose' } as const;
    expect(told(beds, hose)).toEqual(['courgettes 2', 'salad 6', 'beans 5', 'rhubarb 8']);
    expect(told(beds, hose, 6)).toEqual(['courgettes 2', 'salad 4 of 6']);
    expect(planRound(beds, hose, 6).stops[1]).toMatchObject({
      litres: 48,
      choice: { kind: 'minutes', minutes: 4 },
    });
  });

  it('leaves out beds that ask for nothing', () => {
    expect(planRound([bed('wet', wants(0, 0))], CAN)).toEqual({
      stops: [],
      units: 0,
      litres: 0,
      next: [],
      urgentUnits: 0,
    });
  });
});

describe('isUrgentServed', () => {
  const had = (served: PlantingWater['served']) => wants(0, 1, { served });

  it('is so once what could not wait has had its soak, all of it', () => {
    expect(isUrgentServed([bed('salad', had('all'), had(null)), bed('beans', had(null))])).toBe(
      true,
    );
    expect(isUrgentServed([bed('salad', had('all')), bed('potatoes', had('part'))])).toBe(false);
  });

  it('is not so where only what could wait was watered', () => {
    expect(isUrgentServed([bed('beetroot', had(null))])).toBe(false);
    expect(isUrgentServed([])).toBe(false);
  });
});
