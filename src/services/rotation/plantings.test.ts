import { expect, it } from 'vitest';
import { frostDates } from '@/domain/frost';
import type { Planting } from '@/domain/types';
import { testBed, testCrops, testPlanting } from '@/test/growing';
import { sorted } from './plantings';

const bed = testBed('Bed 2');
const april = { from: '2026-04-01', to: '2026-04-20' };
const carrots = (over: Partial<Planting> = {}) =>
  testPlanting(bed.id, 'carrot', 2026, { plan: { sowDirect: april }, ...over });

type Known = Parameters<typeof sorted>[1];
/** Which list a planting is in on a day, or null when it is in neither. */
function listOf(planting: Planting, today: string, harvests: Known['harvests'] = []) {
  const { been, toCome } = sorted([planting], {
    catalogue: { crop: testCrops, variety: () => undefined },
    beds: [bed],
    harvests,
    frost: frostDates(null, undefined, 2026),
    today,
  });
  return been.length > 0 ? 'been' : toCome.length > 0 ? 'to come' : null;
}

it('a plan is still to come, also while it is due, until it is too late for it', () => {
  expect(listOf(carrots(), '2026-02-01')).toBe('to come');
  expect(listOf(carrots(), '2026-04-10')).toBe('to come');
  expect(listOf(carrots(), '2026-04-25')).toBe('to come');
  expect(listOf(carrots(), '2026-11-10')).toBeNull();
});

it('what went in, was cleared or failed has been', () => {
  const sowDirect = '2026-04-10';
  for (const over of [
    { actual: { sowDirect } },
    { actual: { sowDirect, clear: '2026-08-30' } },
    { failed: true },
    // Growing here, or gone, before the app was.
    { plan: {} },
    { plan: {}, actual: { clear: '2026-10-31' } },
  ]) {
    expect(listOf(carrots(over), '2026-04-15'), JSON.stringify(over)).toBe('been');
    expect(listOf(carrots(over), '2028-02-15'), JSON.stringify(over)).toBe('been');
  }
});

it('what is raised elsewhere is to come until it is planted out', () => {
  const plan = { sowIndoors: april, plantOut: { from: '2026-05-20', to: '2026-06-10' } };
  const sown = { sowIndoors: '2026-04-05' };
  expect(listOf(carrots({ plan, actual: sown }), '2026-05-01')).toBe('to come');
  const out = { ...sown, plantOut: '2026-05-25' };
  expect(listOf(carrots({ plan, actual: out }), '2026-06-01')).toBe('been');
});

it('what is being picked went in, though nobody ticked it', () => {
  const plan = carrots();
  const picked = [{ plantingId: plan.id, date: '2026-07-20' }] as unknown as Known['harvests'];
  expect(listOf(plan, '2026-07-21', picked)).toBe('been');
  expect(listOf(plan, '2026-11-10', picked)).toBe('been');
});

it('a crop that the library does not have is left where it is', () => {
  expect(listOf({ ...carrots(), cropId: 'gone' }, '2028-02-15')).toBe('been');
});
