import { describe, expect, it } from 'vitest';
import { nextPlan, usualMethod } from '../schedule';
import { frost, garlic, kale, leek, lettuce } from '../schedule/test-crops';
import type { Crop, ISODate, Rect } from '../types';
import { firstSlot, type Neighbour, type Place, planned, slotFor, spaceIn, strips } from './slot';

const today = '2027-01-10';
/** Three metres by one and twenty. */
const bed = { shape: { type: 'rect', x: 0, y: 0, w: 300, h: 120 } } as const;
const strip = (x: number, w: number): Rect => ({ type: 'rect', x, y: 0, w, h: 120 });
const there = (id: string, until: ISODate | null, over: Partial<Neighbour> = {}): Neighbour => ({
  id,
  noun: id,
  from: null,
  until,
  soonest: until,
  ...over,
});
const place = (...neighbours: Neighbour[]): Place => ({ bed, neighbours, frost, today });

const grown = (crop: Crop) => ({
  crop,
  variety: undefined,
  method: usualMethod({ crop, variety: undefined }, frost, today),
});
const slotIn = (
  crop: Crop,
  at: Place,
  { season, near }: { season?: number; near?: { x: number; y: number } } = {},
) => {
  const choice = grown(crop);
  const spaceOf = (slot: Parameters<typeof spaceIn>[0]) => spaceIn(slot, choice, bed);
  const slot = firstSlot(choice, at, { from: today, season, at: near, spaceOf });
  return { ...slot, space: spaceOf(slot), waitsFor: slot.follows?.neighbours.map(({ id }) => id) };
};

describe('when a crop goes into a bed', () => {
  const next = nextPlan(grown(leek), frost, today);

  it('is at its next chance when nothing is in the way', () => {
    expect(slotIn(leek, place())).toMatchObject({
      dated: { plan: next, pinned: [] },
      follows: null,
      space: 'enough',
    });
  });

  it('is at its next chance beside others, as long as they leave enough', () => {
    const slot = slotIn(leek, place(there('garlic', '2027-07-20', { region: strip(0, 200) })));
    expect(slot).toMatchObject({ dated: { plan: next }, follows: null, space: 'enough' });
    expect(slot.free.largest).toMatchObject({ x: 200, w: 100 });
  });

  it('is after others when they have the bed, or leave too little of it', () => {
    for (const region of [undefined, strip(0, 260)]) {
      const slot = slotIn(leek, place(there('garlic', '2027-07-20', { region })));
      expect(slot).toMatchObject({ waitsFor: ['garlic'], space: 'enough' });
      expect(slot.from >= '2027-07-20').toBe(true);
      expect(slot.free.freeFraction).toBeGreaterThan(0.95);
    }
  });

  it('is after the first of them that leaves enough', () => {
    const slot = slotIn(
      leek,
      place(
        there('radishes', '2027-06-10', { region: strip(0, 30) }),
        there('peas', '2027-07-05', { region: strip(30, 120) }),
        there('potatoes', '2027-08-01', { region: strip(150, 150) }),
      ),
    );
    expect(slot).toMatchObject({ waitsFor: ['peas'], space: 'enough' });
  });

  it('is not in a later season for the sake of more room', () => {
    const broccoli = there('broccoli', '2028-04-20');
    // Anybody who only wants kale some time can wait for the bed.
    const some = slotIn(kale, place(broccoli));
    expect(some).toMatchObject({ waitsFor: ['broccoli'], space: 'enough' });
    expect(some.from >= '2028-04-20').toBe(true);
    // For this year it has to do with what there is.
    const full = slotIn(kale, place(broccoli), { season: 2027 });
    expect(full).toMatchObject({ follows: null, space: 'none' });
    expect(full.from.slice(0, 4)).toBe('2027');
    const corner = slotIn(kale, place({ ...broccoli, region: strip(0, 240) }), { season: 2027 });
    expect(corner).toMatchObject({ follows: null, space: 'little' });
  });

  it('is at the time with the most room when there is never enough', () => {
    const slot = slotIn(
      lettuce,
      place(
        there('rhubarb', null, { region: strip(0, 235) }),
        there('radishes', '2027-06-10', { region: strip(235, 65) }),
      ),
      { season: 2027 },
    );
    expect(slot).toMatchObject({ waitsFor: ['radishes'], space: 'little' });
  });

  it('goes by the place that somebody points at, if there is any room there', () => {
    const neighbours = place(there('garlic', '2027-07-20', { region: strip(0, 250) }));
    const onCorner = slotIn(leek, neighbours, { near: { x: 280, y: 60 } });
    expect(onCorner).toMatchObject({ dated: { plan: next }, follows: null, space: 'little' });
    const onGarlic = slotIn(leek, neighbours, { near: { x: 100, y: 60 } });
    expect(onGarlic).toMatchObject({ waitsFor: ['garlic'], space: 'enough' });
  });
});

describe('the room that a crop has', () => {
  const spaceWith = (region: Rect | null, quantity = {}, crop = leek) => {
    const free = { freeCm2: 0, freeFraction: 0, largest: region };
    return spaceIn({ free }, { crop, variety: undefined }, bed, quantity);
  };

  it('goes by the bed when nobody has said how many plants there are to be', () => {
    expect(spaceWith(null)).toBe('none');
    expect(spaceWith({ type: 'rect', x: 0, y: 0, w: 30, h: 10 }, {}, kale)).toBe('tight');
    expect(spaceWith(strip(0, 70))).toBe('little');
    expect(spaceWith(strip(0, 80))).toBe('enough');
  });

  it('goes by the number of plants when that is known', () => {
    expect(spaceWith(strip(0, 60), { plants: 8 })).toBe('enough');
    expect(spaceWith(strip(0, 200), { plants: 200 })).toBe('little');
    expect(spaceWith(null, { plants: 1 })).toBe('none');
  });

  it('turns the rows for a number of plants, but not for what fills the ground', () => {
    // Sixteen in rows along the strip, and twenty in rows across it.
    expect(spaceWith(strip(0, 80), { plants: 20 })).toBe('enough');
    expect(spaceWith(strip(0, 80), { plants: 21 })).toBe('little');
    expect(spaceWith(strip(0, 80), { plants: 16, fills: true })).toBe('enough');
    expect(spaceWith(strip(0, 80), { plants: 20, fills: true })).toBe('little');
  });

  it('cuts the ground into strips for repeat sowings', () => {
    expect(strips(strip(0, 160), 2)).toEqual([strip(0, 80), strip(80, 80)]);
    expect(strips(strip(0, 90), 2).map(({ w, h }) => [w, h])).toEqual([
      [90, 60],
      [90, 60],
    ]);
    expect(spaceWith(strip(0, 160), { plants: 20, times: 2 })).toBe('enough');
    expect(spaceWith(strip(0, 160), { plants: 21, times: 2 })).toBe('little');
  });

  it('is none for a sliver between two others', () => {
    const between = place(
      there('garlic', null, { region: strip(0, 140) }),
      there('leeks', null, { region: strip(155, 145) }),
    );
    const dated = planned(nextPlan(grown(garlic), frost, today));
    expect(slotFor(grown(garlic), dated, between).free.largest).toBeNull();
  });
});
