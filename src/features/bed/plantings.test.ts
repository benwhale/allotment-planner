import { expect, it } from 'vitest';
import { frostDates } from '@/domain/frost';
import type { Planting } from '@/domain/types';
import { testBed, testCrops, testPlanting } from '@/test/growing';
import { isToCome, withoutLapsed } from './plantings';

const bed = testBed('Bed 2');
const april = { from: '2026-04-01', to: '2026-04-20' };
const known = (today: string) => ({
  catalogue: { crop: testCrops, variety: () => undefined },
  beds: [bed],
  harvests: [],
  frost: frostDates(null, undefined, 2026),
  today,
});
const carrots = (over: Partial<Planting> = {}) =>
  testPlanting(bed.id, 'carrot', 2026, { plan: { sowDirect: april }, ...over });

it('a plan that was never carried out counts until it is too late for it', () => {
  const plan = carrots();
  expect(withoutLapsed([plan], known('2026-04-25'))).toEqual([plan]);
  expect(withoutLapsed([plan], known('2026-11-10'))).toEqual([]);
});

it('what was started counts for good, and so does a crop that the library does not have', () => {
  const sown = carrots({ actual: { sowDirect: '2026-04-10' } });
  const failed = carrots({ failed: true });
  const unknown = { ...carrots(), cropId: 'gone' };
  const all = [sown, failed, unknown];
  expect(withoutLapsed(all, known('2028-02-15'))).toEqual(all);
});

it('counts what was picked, though nobody logged how it began', () => {
  const plan = carrots();
  const picked = { plantingId: plan.id, date: '2026-07-20' };
  const harvests = [picked] as unknown as Parameters<typeof withoutLapsed>[1]['harvests'];
  expect(withoutLapsed([plan], { ...known('2026-11-10'), harvests })).toEqual([plan]);
});

it('is still to come until it goes in the ground, fails or is cleared', () => {
  expect(isToCome(carrots())).toBe(true);
  expect(isToCome(carrots({ failed: true }))).toBe(false);
  expect(isToCome(carrots({ actual: { sowDirect: '2026-04-10' } }))).toBe(false);
  expect(isToCome(carrots({ actual: { clear: '2026-04-10' } }))).toBe(false);
  // It was growing here before the app was.
  expect(isToCome(carrots({ plan: {} }))).toBe(false);
});
