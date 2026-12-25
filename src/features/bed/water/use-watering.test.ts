import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { db, repo } from '@/db';
import type { WateringEvent } from '@/domain/types';
import { aBed, aPlot } from '@/test/db';
import { useWatering } from './use-watering';

const TODAY = '2027-07-20';

beforeEach(async () => {
  vi.useFakeTimers({ now: Date.UTC(2027, 6, 20, 11), toFake: ['Date'] });
  await act(() => Promise.all(db.tables.map((t) => t.clear())));
});
afterEach(() => {
  vi.useRealTimers();
});

async function aForm(event?: WateringEvent) {
  const { result: plot } = await repo.add('plots', aPlot());
  const { result: bed } = await repo.add('beds', aBed(plot.id));
  const onLogged = vi.fn();
  const props = { bed, defaults: plot.defaults, event, onLogged };
  const { result } = renderHook(() => useWatering(props));
  return { form: result.current, bed, onLogged };
}
const rows = () => db.wateringEvents.toArray();

it('writes one watering down, and each further tap changes that one', async () => {
  const { form, bed, onLogged } = await aForm();
  // In one go, before the screen has heard of the first.
  await Promise.all([
    form.pour({ kind: 'soak' }, TODAY, undefined),
    form.pour({ kind: 'cans', cans: 2 }, TODAY, undefined),
    form.pour({ kind: 'cans', cans: 3 }, TODAY, undefined),
  ]);
  const [event, ...others] = await rows();
  expect(others).toEqual([]);
  expect(event).toMatchObject({ bedId: bed.id, kind: 'cans', litres: 30, date: TODAY });
  expect(onLogged).toHaveBeenCalledOnce();
  expect(onLogged).toHaveBeenCalledWith(expect.objectContaining({ id: event?.id }));
});

it('moves it to another day, and keeps the amount', async () => {
  const { form } = await aForm();
  await form.pour({ kind: 'litres', litres: 25 }, TODAY, undefined);
  await form.move('2027-07-18');
  expect(await rows()).toEqual([
    expect.objectContaining({ kind: 'litres', litres: 25, date: '2027-07-18' }),
  ]);
});

it('writes nothing down for a day alone', async () => {
  const { form } = await aForm();
  await form.move('2027-07-18');
  expect(await rows()).toEqual([]);
});

it('carries on after a tap that could not be saved', async () => {
  const { form } = await aForm();
  await expect(form.pour({ kind: 'cans', cans: 2 }, 'no date', undefined)).rejects.toThrow();
  await form.pour({ kind: 'cans', cans: 1 }, TODAY, undefined);
  expect(await rows()).toEqual([expect.objectContaining({ kind: 'cans', litres: 10 })]);
});

it('says where it came from, before or after the amount', async () => {
  const { form } = await aForm();
  await form.from('shed-butt');
  expect(await rows()).toEqual([]);
  await form.pour({ kind: 'cans', cans: 2 }, TODAY, 'shed-butt');
  await form.pour({ kind: 'cans', cans: 3 }, TODAY, 'shed-butt');
  expect(await rows()).toMatchObject([{ litres: 30, sourceButtId: 'shed-butt' }]);
  await form.from(undefined);
  const [event] = await rows();
  expect(event).toMatchObject({ litres: 30 });
  expect(event).not.toHaveProperty('sourceButtId');
});
