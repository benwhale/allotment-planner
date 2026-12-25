import { act } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db, repo } from '@/db';
import { aBed, aPlot } from '@/test/db';
import { waterNow } from './log-now';

const shown = vi.hoisted(() => vi.fn());
vi.mock('@/app/shell', () => ({ toastUndo: shown }));

const TODAY = '2027-07-20';
const now = { at: Date.UTC(2027, 6, 20, 11) };
/** Puts the clock on by some seconds. */
const later = (seconds: number) => {
  now.at += seconds * 1000;
  vi.setSystemTime(now.at);
};

beforeEach(async () => {
  // Only the clock is held still: the database needs real timers.
  vi.useFakeTimers({ now: now.at, toFake: ['Date'] });
  shown.mockClear();
  await act(() => Promise.all(db.tables.map((t) => t.clear())));
});
afterEach(() => {
  later(60);
  vi.useRealTimers();
});

const choose = vi.fn();
const tap = (bedId: string) =>
  waterNow({ target: { kind: 'bed', id: bedId }, today: TODAY, choose });
const waterings = async () =>
  (await db.wateringEvents.toArray()).filter((e) => e.deletedAt === null);

async function aPlotWithBeds(count = 1) {
  const { result: plot } = await repo.add('plots', aPlot());
  const beds = [];
  for (let i = 1; i <= count; i++) {
    beds.push((await repo.add('beds', aBed(plot.id, { name: `Bed ${i}` }))).result);
  }
  return beds.map((bed) => bed.id);
}

describe('watering in one tap', () => {
  it('logs a good soak for the size of the bed, and offers to undo or change it', async () => {
    const [bedId = ''] = await aPlotWithBeds();
    await tap(bedId);
    const [event] = await waterings();
    expect(event).toMatchObject({ bedId, date: TODAY, kind: 'soak' });
    expect(event?.litres).toBeGreaterThan(20);

    const [title, historyId, options] = shown.mock.calls[0] ?? [];
    expect(title).toBe('Watered Bed 1');
    expect(options.detail).toMatch(/^A good soak, about \d+ litres/);
    expect(options.otherAction.label).toBe('Change amount');
    options.otherAction.run();
    expect(choose).toHaveBeenCalledOnce();
    await repo.undo({ historyId });
    expect(await waterings()).toEqual([]);
  });

  it('takes the water from the butt of the last time, while there is a can left in it', async () => {
    const beds = await aPlotWithBeds(3);
    const [plot] = await db.plots.toArray();
    const { result: butt } = await repo.add('structures', {
      plotId: plot?.id ?? '',
      kind: 'waterbutt',
      name: 'Water butt',
      shape: { type: 'circle', cx: 900, cy: 50, r: 30 },
      z: 0,
      butt: { capacityL: 100, levelL: 100, levelAt: '2027-07-18' },
    });
    await tap(beds[0] ?? '');
    const [first] = await waterings();
    expect(first).not.toHaveProperty('sourceButtId');
    await repo.update('wateringEvents', first?.id ?? '', { litres: 20, sourceButtId: butt.id });

    later(60);
    await tap(beds[1] ?? '');
    expect((await waterings()).map((e) => e.sourceButtId)).toEqual([butt.id, butt.id]);
    expect(shown.mock.lastCall?.[2].detail).toMatch(/^A good soak, .* from the water butt$/);
    // By now it is empty.
    later(60);
    await tap(beds[2] ?? '');
    expect((await waterings()).filter((e) => e.sourceButtId === undefined)).toHaveLength(1);
    expect(shown.mock.lastCall?.[2].detail).not.toMatch(/butt/);
  });

  it('takes two quick taps for one', async () => {
    const [bedId = ''] = await aPlotWithBeds();
    await Promise.all([tap(bedId), tap(bedId)]);
    expect(await waterings()).toHaveLength(1);
  });

  it('logs two beds one after the other', async () => {
    const beds = await aPlotWithBeds(2);
    for (const bedId of beds) await tap(bedId);
    expect((await waterings()).map((e) => e.bedId).sort()).toEqual([...beds].sort());
  });

  it('opens what was logged when the bed was watered today already', async () => {
    const [bedId = ''] = await aPlotWithBeds();
    choose.mockClear();
    await tap(bedId);
    later(3600);
    await tap(bedId);
    expect(choose).toHaveBeenCalledOnce();
    expect(await waterings()).toHaveLength(1);
  });

  it('waters again after the last one was undone', async () => {
    const [bedId = ''] = await aPlotWithBeds();
    await tap(bedId);
    await repo.undo({ historyId: shown.mock.calls[0]?.[1] });
    later(5);
    await tap(bedId);
    expect(await waterings()).toHaveLength(1);
  });
});
