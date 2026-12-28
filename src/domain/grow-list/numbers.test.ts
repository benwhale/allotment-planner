import { describe, expect, it } from 'vitest';
import { builtInCrops } from '../../data/crops';
import type { Crop } from '../types';
import {
  askFor,
  isCounted,
  plantsEach,
  sownAgain,
  tooFewWords,
  usualPlants,
  yieldWords,
} from './numbers';
import { usualRepeat } from './stand';

const crop = (id: string): Crop => {
  const found = builtInCrops.find((one) => one.id === id);
  if (!found) throw new Error(`No ${id}`);
  return found;
};
const usual = (id: string, household?: number) => usualPlants(crop(id), {}, household);

describe('the usual number of plants', () => {
  it('is what the owner of the plot asked for, for two', () => {
    expect(['tomato', 'courgette', 'pumpkin'].map((id) => usual(id))).toEqual([6, 3, 3]);
    expect(['potato-first-early', 'potato-second-early'].map((id) => usual(id))).toEqual([20, 12]);
    // Half an ordinary bed each.
    const legumes = ['broad-bean', 'runner-bean', 'dwarf-french-bean', 'pea', 'mangetout'];
    expect(legumes.map((id) => usual(id))).toEqual([18, 14, 24, 60, 60]);
  });

  it('comes from what people eat and what a plant gives, for the rest', () => {
    expect(['kale', 'leek', 'parsnip', 'onion'].map((id) => usual(id))).toEqual([4, 40, 30, 60]);
  });

  it('follows the household, and is never none', () => {
    expect([1, 2, 4].map((household) => usual('tomato', household))).toEqual([3, 6, 12]);
    expect([1, 2, 3].map((household) => usual('courgette', household))).toEqual([2, 3, 5]);
    for (const { id } of builtInCrops.filter(isCounted)) {
      expect(usual(id, 1), id).toBeGreaterThanOrEqual(1);
      expect(usual(id, 12), id).toBeLessThanOrEqual(999);
    }
  });

  it('is enough sweetcorn to pollinate, also for one', () => {
    expect([1, 2, 4].map((household) => usual('sweetcorn', household))).toEqual([9, 12, 25]);
    expect(usualPlants(crop('sweetcorn'), { amount: 'little' })).toBe(9);
    expect(tooFewWords(crop('sweetcorn'), 8)).toMatch(/^Fewer than 9/);
    expect([tooFewWords(crop('sweetcorn'), 9), tooFewWords(crop('leek'), 1)]).toEqual(['', '']);
  });

  it('is only for crops that the library has, and that people count', () => {
    expect(isCounted(crop('parsley'))).toBe(false);
    expect(usual('rocket')).toBeNull();
    expect(builtInCrops.filter(isCounted)).toHaveLength(63);
  });

  it('is halved or doubled by an amount from before there were numbers', () => {
    const tomato = crop('tomato');
    expect(usualPlants(tomato, { amount: 'little' })).toBe(3);
    expect(usualPlants(tomato, { amount: 'lots' })).toBe(12);
  });
});

describe('each sowing', () => {
  it('has its share of the season, but a batch of what is picked young', () => {
    const [beans, radish] = [crop('dwarf-french-bean'), crop('radish')];
    expect(plantsEach(beans, { succession: true }, 2)).toBe(24 / usualRepeat(beans).times);
    expect(plantsEach(radish, { succession: true }, 2)).toBe(plantsEach(radish, {}, 2));
  });

  it('keeps the total of their own number when it is sown again, and back', () => {
    const beans = crop('dwarf-french-bean');
    const again = sownAgain(beans, { plants: 40 }, true);
    expect(again).toEqual({ plants: 10, succession: true });
    expect(sownAgain(beans, again, false)).toEqual({ plants: 40, succession: undefined });
    expect(sownAgain(crop('radish'), { plants: 30 }, true)).toMatchObject({ plants: 30 });
    expect(sownAgain(beans, {}, true)).toEqual({ plants: undefined, succession: true });
  });
});

it('keeps a number that was set, unless it is the usual one', () => {
  const tomato = crop('tomato');
  expect(askFor(tomato, 8, {}, 2)).toEqual({ amount: undefined, plants: 8 });
  expect(askFor(tomato, 6, {}, 2)).toEqual({ amount: undefined, plants: undefined });
  expect(plantsEach(tomato, { plants: 8, amount: 'lots' }, 4)).toBe(8);
});

it('says what so many plants give, where somebody has a figure', () => {
  const words = (id: string, plants: number) => yieldWords(crop(id), plants);
  expect(words('tomato', 6)).toBe('11 kg');
  expect(words('pea', 60)).toBe('1.5 kg');
  expect(words('sweet-pepper', 4)).toBe('24 peppers');
  expect(words('garlic', 40)).toBeNull();
  expect(words('courgette', 3)).toBeNull();
});
