import { describe, expect, it } from 'vitest';
import { builtInCatalogue } from '@/data/crops';
import { nextPlan, referenceFrost } from '@/domain/schedule';
import type { Bed, Crop, Planting } from '@/domain/types';
import { testBed } from '@/test/growing';
import { bedsFor, type Records } from './beds';

const frost = referenceFrost(2027);
const today = '2027-02-20';
const crop = (id: string) => builtInCatalogue.crop(id) as Crop;

let count = 0;
const meta = () => ({ id: `row-${++count}`, createdAt: 0, updatedAt: 0, deletedAt: null, rev: 1 });
const bed = (name: string): Bed => testBed(name.toLowerCase().replace(' ', '-'), { name });

/** Planted a while ago, or planned for a year. */
function planting(
  cropId: string,
  bedId: string,
  seasonYear: number,
  over: Partial<Planting> = {},
): Planting {
  const [method] = crop(cropId).methods;
  if (!method) throw new Error(cropId);
  const plan = nextPlan({ crop: crop(cropId), method }, frost, `${seasonYear}-01-01`);
  return {
    ...meta(),
    plotId: 'plot',
    bedId,
    cropId,
    methodId: method.id,
    layout: 'rows',
    seasonYear,
    plan,
    actual: {},
    seed: 1,
    ...over,
  };
}

const records = (beds: Bed[], plantings: Planting[]): Records => ({
  beds,
  plantings,
  harvests: [],
  amendments: [],
  problemLogs: [],
  crop: builtInCatalogue.crop,
  variety: builtInCatalogue.variety,
});
const choices = (cropId: string, r: Records) =>
  bedsFor({ crop: crop(cropId), variety: undefined }, r, frost, today);

describe('the beds for a crop', () => {
  it('are all there, by number, when nothing is in them', () => {
    const beds = [bed('Bed 10'), bed('Bed 2'), bed('Bed 1')];
    const found = choices('courgette', records(beds, []));
    expect(found.map((c) => c.bed.name)).toEqual(['Bed 1', 'Bed 2', 'Bed 10']);
    expect(found[0]).toMatchObject({
      room: 'free',
      roomWords: 'Nothing in it.',
      rotation: 'ok',
      rotationWords: '',
    });
  });

  it('come last when the same family grew there a year ago', () => {
    const beds = [bed('Bed 1'), bed('Bed 2')];
    const before = planting('kale', 'bed-1', 2026, {
      actual: { sowDirect: '2026-04-20', clear: '2026-12-01' },
    });
    const [first, second] = choices('calabrese', records(beds, [before]));
    expect(first?.bed.name).toBe('Bed 2');
    expect(second).toMatchObject({ rotation: 'avoid', room: 'free' });
    expect(second?.rotationWords).toMatch(/brassicas/i);
  });

  it('say when they are full, and with what', () => {
    const beds = [bed('Bed 1'), bed('Bed 2')];
    const rhubarb = planting('rhubarb', 'bed-1', 2026, { plan: {}, actual: {} });
    const [free, full] = choices('courgette', records(beds, [rhubarb]));
    expect(free?.bed.name).toBe('Bed 2');
    expect(full).toMatchObject({ room: 'full', roomWords: 'Full of rhubarb.' });
  });

  it('say when what is there will be gone in time', () => {
    const early = planting('radish', 'bed-1', 2027);
    const [only] = choices('winter-cabbage', records([bed('Bed 1')], [early]));
    expect(only).toMatchObject({ room: 'free', roomWords: 'Free by then, after the radishes.' });
  });

  it('can be shared when only part is taken', () => {
    const half = planting('garlic', 'bed-1', 2027, {
      plan: {},
      actual: {},
      region: { type: 'rect', x: 0, y: 0, w: 150, h: 120 },
    });
    const [only] = choices('beetroot', records([bed('Bed 1')], [half]));
    expect(only).toMatchObject({
      room: 'part',
      roomWords: 'Part of it is free, beside the garlic.',
    });
  });
});
