/** Moving or resizing a bed leaves the days before that as they were. */
import { describe, expect, it } from 'vitest';
import { layoutOn, shiftThen } from '../domain/beds';
import { regionToWorld, translate } from '../domain/geometry';
import type { New, Planting, Rect } from '../domain/types';
import { aBed, aPlot, testDb } from '../test/db';

const DAY = 86_400_000;
const box = (x: number, y: number, w: number, h: number): Rect => ({ type: 'rect', x, y, w, h });

/** A bed that is ten days old on 20 April 2027. */
async function oldBed() {
  const t = testDb();
  const { result: plot } = await t.repo.add('plots', aPlot());
  const { result: bed } = await t.repo.add(
    'beds',
    aBed(plot.id, { shape: box(100, 100, 300, 120) }),
  );
  t.clock.now += 10 * DAY;
  const crop = async (region: Rect, clear?: string) => {
    const row: New<Planting> = {
      ...{ plotId: plot.id, bedId: bed.id, cropId: 'leek', methodId: 'plants', layout: 'rows' },
      ...{ seasonYear: 2027, plan: {}, actual: clear ? { clear } : {}, seed: 1, region },
    };
    return (await t.repo.add('plantings', row)).result.id;
  };
  const move = (shape: Rect) =>
    t.repo.update('beds', bed.id, { shape }, 'Move', { scope: 'layout' });
  const now = async () => (await t.db.beds.get(bed.id)) ?? bed;
  /** Where the ground of a crop is drawn on a day. */
  const standsOn = async (id: string, date: string) => {
    const [then] = layoutOn({ beds: [await now()] }, date).beds;
    const { region } = (await t.db.plantings.get(id)) ?? {};
    if (!then || !region) return null;
    const by = shiftThen(then) ?? { x: 0, y: 0 };
    return regionToWorld(then.shape, translate(region, by.x, by.y));
  };
  return { ...t, plot, bed, crop, move, now, standsOn };
}

describe('the earlier places of a bed', () => {
  it('keeps where it was until the day it is moved', async () => {
    const { move, now } = await oldBed();
    await move(box(500, 100, 300, 120));
    const layout = { beds: [await now()] };
    expect(layoutOn(layout, '2027-04-19').beds[0]?.shape).toEqual(box(100, 100, 300, 120));
    expect(layoutOn(layout, '2027-04-20')).toBe(layout);
    expect(layoutOn(layout, '2027-04-19')).toBe(layoutOn(layout, '2026-01-01'));
  });

  it('counts the moves of one day as one, and none that ends where it began', async () => {
    const { move, now } = await oldBed();
    await move(box(500, 100, 300, 120));
    await move(box(600, 100, 300, 120));
    expect((await now()).earlier).toMatchObject([
      { until: '2027-04-20', shape: box(100, 100, 300, 120) },
    ]);
    await move(box(100, 100, 300, 120));
    expect(await now()).not.toHaveProperty('earlier');
  });

  it('has none for a bed that was added the same day', async () => {
    const { repo, db, plot } = await oldBed();
    const { result } = await repo.add('beds', aBed(plot.id));
    await repo.update('beds', result.id, { shape: box(0, 200, 300, 120) });
    expect(await db.beds.get(result.id)).not.toHaveProperty('earlier');
  });

  it('leaves a crop from before where it stood, whole, when the bed shrinks and moves', async () => {
    const { crop, move, clock, standsOn, db } = await oldBed();
    const id = await crop(box(0, 0, 300, 120), '2027-04-15');
    await move(box(250, 100, 150, 120)); // the left half goes
    clock.now += 5 * DAY;
    await move(box(700, 300, 150, 120));
    clock.now += 5 * DAY;
    await move(box(650, 300, 200, 120)); // and grows on the left
    expect(await standsOn(id, '2027-04-10')).toEqual(box(100, 100, 300, 120));
    expect(await db.plantings.get(id)).not.toHaveProperty('needsConfirm');
  });

  it.each(['changed', 'undone'])('trims a crop whose clearing is %s after all', async (how) => {
    const { crop, move, repo, db } = await oldBed();
    const id = await crop(box(0, 0, 300, 120));
    const actual = { clear: '2027-04-15' };
    const { historyId } = await repo.update('plantings', id, { actual }, 'Clear');
    await move(box(250, 100, 150, 120));
    expect((await db.plantings.get(id))?.region).toEqual(box(-150, 0, 300, 120));
    if (how === 'undone' && historyId) {
      expect(await repo.undo({ historyId })).toMatchObject({ ok: true });
    } else await repo.update('plantings', id, { actual: { clear: '2027-05-20' } });
    expect(await db.plantings.get(id)).toMatchObject({
      region: box(0, 0, 150, 120),
      needsConfirm: true,
    });
  });

  it('still trims a crop that is there', async () => {
    const { crop, move, db } = await oldBed();
    const id = await crop(box(0, 0, 300, 120));
    await move(box(250, 100, 150, 120));
    expect(await db.plantings.get(id)).toMatchObject({
      region: box(0, 0, 150, 120),
      needsConfirm: true,
    });
  });

  it('goes back with Undo and again with Redo', async () => {
    const { crop, move, repo, now, db } = await oldBed();
    const id = await crop(box(0, 0, 300, 120), '2027-04-15');
    const [bed, planting] = [await now(), await db.plantings.get(id)];
    await move(box(250, 100, 150, 120));
    const moved = await now();
    expect(await repo.undo({ scope: 'layout' })).toMatchObject({ ok: true });
    expect(await now()).toMatchObject({ shape: bed.shape });
    expect(await now()).not.toHaveProperty('earlier');
    expect((await db.plantings.get(id))?.region).toEqual(planting?.region);
    expect(await repo.redo({ scope: 'layout' })).toMatchObject({ ok: true });
    expect((await now()).earlier).toEqual(moved.earlier);
  });

  it('trims the crops of before as well when only the drawing was put right', async () => {
    const { crop, move, repo, bed, db } = await oldBed();
    const id = await crop(box(0, 0, 300, 120), '2027-04-15');
    await move(box(250, 100, 150, 120));
    await repo.update('beds', bed.id, { earlier: undefined });
    expect((await db.plantings.get(id))?.region).toEqual(box(0, 0, 150, 120));
  });
});
