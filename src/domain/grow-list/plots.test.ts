import { describe, expect, it } from 'vitest';
import { type FreeSpace, type Spacing, spacingOf } from '../spacing';
import type { Rect, Support } from '../types';
import { allot, asMuchAs, hasTurnedRows, type SetOut, setOut, usualAmount } from './plots';

const bed = { shape: { type: 'rect', x: 40, y: 60, w: 300, h: 120 } } as const;
const whole: Rect = { type: 'rect', x: 0, y: 0, w: 300, h: 120 };
const right: Rect = { ...whole, x: 150, w: 150 };
const empty: FreeSpace = { largest: whole, freeFraction: 1, freeCm2: 300 * 120 };
const halfFree: FreeSpace = { largest: right, freeFraction: 0.5, freeCm2: 150 * 120 };
const spacing: Spacing = { inRowCm: 15, betweenRowCm: 30 };

const plotsFor = (free: FreeSpace, times: number, over: Partial<SetOut> = {}) =>
  allot(free, times, bed, { spacing, layout: 'rows', amount: { share: 1 }, ...over });

describe('the ground for a crop', () => {
  it('is the whole bed when it is empty, and else all that is free', () => {
    const [all] = plotsFor(empty, 1).plots;
    expect(all).toMatchObject({ region: undefined, fit: { count: 80, rows: 4 } });
    const beside = plotsFor(halfFree, 1);
    expect(beside).toMatchObject({ mostPlants: 40, plots: [{ region: right }] });
  });

  it('is no more than the plants that were asked for need, at the end that was pointed at', () => {
    const [first] = plotsFor(empty, 1, { amount: { plants: 24 } }).plots;
    expect(first).toMatchObject({ region: { x: 0, w: 90, h: 120 }, fit: { count: 24 } });
    const near = { x: 280, y: 60 };
    const [last] = plotsFor(empty, 1, { amount: { plants: 24 }, near }).plots;
    expect(last?.region).toMatchObject({ x: 210, w: 90 });
    const most = plotsFor(halfFree, 1, { amount: { plants: 500 } });
    expect(most).toMatchObject({ mostPlants: 40, plots: [{ fit: { count: 40 } }] });
  });

  it('is shared by repeat sowings, side by side', () => {
    const { plots } = plotsFor(empty, 3, { amount: { share: 0.25 } });
    const strips = plots.map(({ region }) => region as Rect);
    const [{ w, h } = whole] = strips;
    expect(strips).toEqual([0, 1, 2].map((n) => ({ ...strips[0], x: n * w })));
    // A quarter of the bed for each of them, and no part of a row.
    expect(Math.round((100 * w * h) / (300 * 120))).toBe(25);
  });

  it('is where a plan has it already, or as much in new places when it is sown more often', () => {
    const spots = [0, 150].map((x) => ({ region: { ...whole, x, w: 100 }, plantCount: 12 }));
    const two = plotsFor(empty, 2, { amount: { spots } });
    expect(two.plots.map(({ region }) => region)).toEqual(spots.map(({ region }) => region));
    const three = plotsFor(empty, 3, { amount: { spots } });
    expect(three.plots.map(({ fit }) => fit.count)).toEqual([12, 12, 12]);
  });

  it('is what was drawn, and has its rows the other way when that was asked for', () => {
    const drawn = { amount: { region: right } } as const;
    expect(plotsFor(empty, 1, drawn).plots[0]).toMatchObject({ region: right, fit: { rows: 4 } });
    const [turned] = plotsFor(empty, 1, { ...drawn, isTurned: true }).plots;
    expect(turned?.fit).toMatchObject({ rowDirectionDeg: 90, rows: 5 });
  });

  it('stays as it was drawn for fewer plants, and is shared by repeat sowings', () => {
    const drawn = (count?: number) => ({ amount: { region: right, count } });
    const few = plotsFor(empty, 1, drawn(12));
    expect(few).toMatchObject({ mostPlants: 40, plots: [{ region: right, fit: { count: 12 } }] });
    expect(plotsFor(empty, 1, drawn(500)).plots[0]?.fit.count).toBe(40);
    const { plots } = plotsFor(empty, 2, drawn());
    expect(plots.map(({ region }) => region)).toEqual([
      { ...right, w: 75 },
      { ...right, x: 225, w: 75 },
    ]);
  });
});

describe('the ground for as many plants as before', () => {
  const crop = {
    spacing: { inRowCm: 20, betweenRowCm: 55 },
    height: { cm: 240, needsSupport: true },
  };
  /** Set out as one support has them, and then as another does. */
  const change = (plants: number, before: Support, after: Support) => {
    const held = (support: Support, over: Partial<SetOut> = {}) => {
      const amount = { plants };
      return plotsFor(empty, 1, { spacing: spacingOf(crop, { support }), amount, ...over });
    };
    const [first] = held(before).plots;
    const stored = { layout: 'rows', support: after, ...first, ...setOut(first?.fit as never) };
    const isTurned = hasTurnedRows(stored as never, crop, bed);
    return held(after, { isTurned }).plots[0]?.fit;
  };

  it('holds them all when something else holds them up, whichever way their rows ran', () => {
    for (let plants = 5; plants <= 18; plants++) {
      expect(change(plants, 'wigwam', 'double-row')).toMatchObject({ count: plants, rows: 2 });
      expect(change(plants, 'double-row', 'wigwam')?.count).toBe(plants);
    }
    for (let plants = 5; plants <= 30; plants++) {
      expect(change(plants, 'net', 'double-row')?.count).toBe(plants);
    }
  });

  it('has no way that rows run for what stands round a wigwam', () => {
    const [ring] = plotsFor(empty, 1, { spacing: spacingOf(crop, { support: 'wigwam' }) }).plots;
    expect(setOut(ring?.fit as never)).toEqual({ plantCount: 18, rowDirectionDeg: undefined });
  });
});

describe('how much of a bed', () => {
  it('is a quarter for each sowing of what is sown little and often', () => {
    const often = { everyDays: 14, maxSowings: 6 };
    expect(usualAmount({ succession: often } as never)).toEqual({ share: 0.25 });
    expect(usualAmount({ id: 'radish', succession: often } as never)).toEqual({ share: 1 / 12 });
    expect(usualAmount({} as never)).toEqual({ share: 1 });
  });

  it('is the same in another bed, or all of it for what had all of this one', () => {
    const region = { ...whole, w: 150 };
    expect(asMuchAs({ region, plantCount: 12 }, bed)).toEqual({ plants: 12 });
    expect(asMuchAs({ region: undefined, plantCount: 80 }, bed)).toEqual({ share: 1, before: 80 });
    // What is scattered is not counted, and what has lost its bed only has its number.
    expect(asMuchAs({ region }, bed)).toEqual({ share: 0.5 });
    expect(asMuchAs({ region: undefined, plantCount: 12 }, undefined)).toEqual({ plants: 12 });
  });

  it('is stored as a number and the way the rows run, but not for what is scattered', () => {
    const fitAs = (layout: SetOut['layout']) =>
      setOut(plotsFor(empty, 1, { layout }).plots[0]?.fit as never);
    expect(fitAs('rows')).toEqual({ plantCount: 80, rowDirectionDeg: 0 });
    expect(fitAs('broadcast')).toEqual({ plantCount: undefined, rowDirectionDeg: undefined });
  });
});
