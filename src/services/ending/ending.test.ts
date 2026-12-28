import { beforeAll, describe, expect, it } from 'vitest';
import { builtInCatalogue } from '@/data/crops';
import { db, repo } from '@/db';
import { isLeftOutOf } from '@/domain/schedule';
import type { Crop, CropMethod, Planting } from '@/domain/types';
import { aBed, aPlot } from '@/test/db';
import { causesFor, causeWords, fail, leaveOutIn, sayWhy, takeBack, whyOf } from '.';

const crop = (id: string) => builtInCatalogue.crop(id) as Crop;

describe('why a crop failed', () => {
  const labels = (id: string, methodId: CropMethod['id'], on: string) =>
    causesFor(crop(id), { methodId }, on).map(({ label }) => label);

  it('names what the crop is known for at that time of year first', () => {
    const july = labels('tomato', 'indoor-sow', '2027-07-20');
    expect(july.slice(0, 4)).toContain('Blight');
    expect(july).toEqual(expect.arrayContaining(['Dried out', 'Not sure']));
    expect(labels('tomato', 'indoor-sow', '2027-03-20')).not.toContain('Blight');
  });

  it('has no two answers alike', () => {
    for (const { id, methods } of builtInCatalogue.crops) {
      const all = labels(id, methods[0]?.id ?? 'plants', '2027-07-20');
      expect(new Set(all).size, id).toBe(all.length);
    }
  });

  it('is put into words, unless nobody knows', () => {
    const causes = causesFor(crop('tomato'), { methodId: 'indoor-sow' }, '2027-07-20');
    expect(causeWords(whyOf(causes, 'late-blight'))).toBe('Blight');
    expect(causeWords({ cause: 'no-show' })).toBe('Never came up');
    expect(causeWords({ cause: 'unknown' })).toBeUndefined();
    expect(whyOf(causes, 'other', 'A goat')).toEqual({ cause: 'other', note: 'A goat' });
  });
});

describe('writing it down', () => {
  let id: string;
  const beetroot = crop('beetroot');
  const stored = async () => (await db.plantings.get(id)) as Planting;

  beforeAll(async () => {
    await db.open();
    const { result: plot } = await repo.add('plots', aPlot());
    const { result: bed } = await repo.add('beds', aBed(plot.id));
    const { result } = await repo.add('plantings', {
      ...{ plotId: plot.id, bedId: bed.id, cropId: 'beetroot', methodId: 'direct-sow' },
      ...{ seasonYear: 2027, layout: 'rows', seed: 1, actual: {} },
      plan: { sowDirect: { from: '2027-04-20', to: '2027-05-10' } },
    });
    id = result.id;
  });

  it('leaves out a plan without a day, and takes that back', async () => {
    await repo.transaction('Left out', (tx) => leaveOutIn(tx, id));
    expect(isLeftOutOf(await stored())).toBe(true);
    await takeBack('After all', { id, crop: beetroot });
    expect(await stored()).not.toHaveProperty('failed');
  });

  it('keeps why and roughly when, all in one step that can be undone', async () => {
    const when = { date: '2027-06-15', isRough: true };
    const step = await fail('Failed', { id, crop: beetroot }, when);
    const row = await stored();
    expect(row).toMatchObject({ failed: true, about: { clear: '2027-06-15' } });
    expect(row).not.toHaveProperty('failedWhy');
    expect(isLeftOutOf(row)).toBe(false);
    await sayWhy('Why', id, { cause: 'dry' });
    expect(await stored()).toMatchObject({ failedWhy: { cause: 'dry' } });
    await takeBack('After all', { id, crop: beetroot });
    const { actual, ...rest } = await stored();
    expect(actual).toEqual({});
    for (const gone of ['failed', 'failedWhy', 'about']) expect(rest).not.toHaveProperty(gone);
    expect(step).toBeTypeOf('number');
  });
});
