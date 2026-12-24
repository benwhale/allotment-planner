import { describe, expect, it } from 'vitest';
import { builtInCatalogue } from '../../data/crops';
import type { Crop } from '../types';
import { countedAs, lookAgainOn, usualAmount } from './harvest';

const crop = (id: string) => builtInCatalogue.crop(id) as Crop;

describe('countedAs', () => {
  it.each([
    ['leek', 'leeks'],
    ['cauliflower', 'cauliflowers'],
    ['pumpkin', 'pumpkins'],
    ['sweetcorn', 'cobs'],
    ['florence-fennel', 'plants'],
    ['lettuce-hearting', 'plants'],
  ])('%s is counted in %s', (id, words) => {
    expect(countedAs(crop(id))).toBe(words);
  });

  it.each([
    'carrot', // too small
    'courgette',
    'kale', // by the handful
    'garlic', // comes up all at once
    'jerusalem-artichoke', // many to a plant
    'potato-first-early',
    'apple',
  ])('nobody counts %s', (id) => {
    expect(countedAs(crop(id))).toBeUndefined();
  });
});

it('asks again four days after a crop was not ready, or after it is due', () => {
  const ready = (from: string) => ({ window: { from, to: '2027-08-31' } });
  expect(lookAgainOn(ready('2027-06-15'), '2027-06-18')).toBe('2027-06-22');
  expect(lookAgainOn(ready('2027-06-21'), '2027-06-18')).toBe('2027-06-25');
});

describe('usualAmount', () => {
  it('is the same as last time', () => {
    const earlier = [
      { date: '2027-07-01', quantity: { kind: 'rough', size: 'handful' } },
      { date: '2027-07-09', quantity: { kind: 'rough', size: 'trug' } },
      { date: '2027-07-05', quantity: { kind: 'g', g: 400 } },
    ] as const;
    expect(usualAmount(crop('courgette'), earlier)).toEqual({ kind: 'rough', size: 'trug' });
  });
  it('is a fair guess the first time', () => {
    expect(usualAmount(crop('courgette'), [])).toEqual({ kind: 'rough', size: 'bowl' });
    expect(usualAmount(crop('leek'), [])).toEqual({ kind: 'count', n: 1 });
  });
});
