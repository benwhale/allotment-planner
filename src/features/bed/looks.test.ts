import { expect, it } from 'vitest';
import type { AdvisedBedWater } from '@/domain/water';
import { testAmendment, testBed } from '@/test/growing';
import { bedLook } from './looks';

const TODAY = '2026-06-15';
const bed = testBed('Bed 1');
/** Fine today and in need of water in two days, with something growing or with nothing. */
const water = (planted: boolean) =>
  ({
    date: TODAY,
    planted,
    advice: { action: 'none', reasons: [] },
    series: [
      { date: TODAY, state: 'fine' },
      { date: '2026-06-17', state: 'today' },
    ],
  }) as unknown as AdvisedBedWater;

it('shows how wet a bed is, today and on the date the map is set to', () => {
  expect(bedLook(bed, water(true), [], TODAY)).toMatchObject({ moisture: 'fine' });
  expect(bedLook(bed, water(true), [], '2026-06-17')).toMatchObject({ moisture: 'today' });
});

it('asks for water only when there is something to water, and when it is time', () => {
  expect(bedLook(bed, water(true), [], TODAY)).not.toHaveProperty('needsWater');
  expect(bedLook(bed, water(true), [], '2026-06-17')).toMatchObject({ needsWater: 'today' });
  expect(bedLook(bed, water(false), [], '2026-06-17')).not.toHaveProperty('needsWater');
});

it('shows what is on the bed and in it, with or without weather', () => {
  const ledger = [
    testAmendment(bed.id, 'manure', '2026-03-01'),
    testAmendment(bed.id, 'covered', '2026-05-01', { cover: 'fleece' }),
    testAmendment(bed.id, 'mulch', '2026-05-02', { mulch: 'straw' }),
  ];
  const covered = { ...bed, cover: 'fleece', mulch: 'straw' } as const;
  expect(bedLook(covered, undefined, ledger, TODAY)).toEqual({
    cover: 'fleece',
    mulch: 'straw',
    manured: true,
    weedy: false,
    spoken: ['covered'],
  });
  // Before the fleece went on.
  expect(bedLook(covered, undefined, ledger, '2026-04-01')).toMatchObject({
    cover: 'open',
    spoken: [],
  });
});
