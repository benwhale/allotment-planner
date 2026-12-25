import { describe, expect, it } from 'vitest';
import type { Planting, Plot } from '@/domain/types';
import { aPlot } from '@/test/db';
import { type Known, stepsFor } from './steps';

const plot = { ...aPlot(), id: 'plot' } as Plot;
const today = '2027-01-10';
const nothing: Known = {
  plot,
  things: [],
  beds: [{ soil: 'loam' }],
  plantings: [],
  wanted: 0,
  firstSoil: 'loam',
  checklist: {},
  lastBackupAt: null,
  isInstalled: false,
  today,
};
const left = (known: Partial<Known>) =>
  stepsFor({ ...nothing, ...known })
    .filter(({ isDone }) => !isDone)
    .map(({ id }) => id);
const planting = (fields: Partial<Planting>) =>
  ({
    id: 'planting',
    cropId: 'leek',
    methodId: 'plants',
    plan: {},
    actual: {},
    ...fields,
  }) as Planting;

describe('what is left to set up', () => {
  it('is everything that nobody has done yet, the most useful first', () => {
    expect(left({})).toEqual(['location', 'install', 'soil', 'growing', 'plan', 'backup']);
  });

  it('is told from what there is, wherever in the app it was done', () => {
    const location = { lat: 1, lon: 1, timezone: 'Europe/London' };
    expect(left({ plot: { ...plot, location } })).not.toContain('location');
    expect(left({ isInstalled: true })).not.toContain('install');
    // In the browser of an Android phone, after it was installed from there.
    expect(left({ checklist: { install: true } })).not.toContain('install');
    // The soil that every plot starts with says nothing, unless somebody has said that it is right.
    expect(left({ checklist: { soil: true } })).not.toContain('soil');
    const clay = { ...plot, defaults: { ...plot.defaults, soil: 'clay' } } as const;
    expect(left({ plot: clay, beds: [{ soil: 'clay' }] })).not.toContain('soil');
    expect(left({ beds: [{ soil: 'loam' }, { soil: 'clay' }] })).not.toContain('soil');
    expect(left({ wanted: 1 })).not.toContain('plan');
    expect(left({ lastBackupAt: 1 })).not.toContain('backup');
  });

  it('counts what has a question mark on the map', () => {
    const things = [{ needsConfirm: true }, { needsConfirm: true }, {}];
    const map = stepsFor({ ...nothing, things }).find(({ id }) => id === 'map');
    expect(map).toMatchObject({ isDone: false });
    expect(map?.detail).toMatch(/^2 things have a question mark/);
    expect(left({ things: [{}] })).not.toContain('map');
  });

  it('asks for the crops that stand there, and then for those to be checked', () => {
    const grown = { plan: {}, actual: { plantOut: '2026-10-20' } } as const;
    expect(left({ plantings: [planting(grown)] })).not.toContain('growing');
    const guessed = stepsFor({
      ...nothing,
      plantings: [planting({ ...grown, needsConfirm: true })],
    });
    expect(guessed.find(({ id }) => id === 'growing')).toMatchObject({
      isDone: false,
      title: 'Check what is growing',
      detail: expect.stringMatching(/^1 crop says “Check this”/),
    });
    const nowhere = planting({ ...grown, needsConfirm: true, bedId: null });
    expect(left({ plantings: [nowhere] })).not.toContain('growing');
    // One that is only planned is not growing, but it is a plan.
    const planned = planting({
      plan: { sowDirect: { from: '2027-04-01', to: '2027-04-20' } },
      actual: {},
    });
    expect(left({ plantings: [planned] })).toContain('growing');
    expect(left({ plantings: [planned] })).not.toContain('plan');
  });
});
