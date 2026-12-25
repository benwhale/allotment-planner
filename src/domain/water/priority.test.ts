import { describe, expect, it } from 'vitest';
import { builtInCatalogue } from '../../data/crops';
import type { Crop, ISODate, Planting } from '../types';
import { makePlanting } from './fixtures/build';
import { dryLife, priorityOf, TURNS, turnOf } from './priority';

const TODAY = '2026-07-15';
const cropOf = (id: string) => builtInCatalogue.crop(id) as Crop;

/** Its rank on some days, for a planting that has settled in. */
function ranksOn(over: Partial<Planting> & Pick<Planting, 'cropId'>, dates: readonly ISODate[]) {
  const life = dryLife(makePlanting(over), cropOf(over.cropId), TODAY);
  return dates.map((date) => {
    const { rank, because } = priorityOf(life, date, { young: null, hasSettled: true });
    return because ?? rank;
  });
}

describe('what a crop minds about a dry spell', () => {
  it('is that it is new, before anything else', () => {
    for (const cropId of ['lettuce-hearting', 'beetroot', 'onion']) {
      const life = dryLife(makePlanting({ cropId }), cropOf(cropId), TODAY);
      for (const young of ['sown', 'planted'] as const) {
        expect(priorityOf(life, TODAY, { young, hasSettled: false })).toEqual({
          rank: 'first',
          because: young,
        });
      }
    }
  });

  it('is there all along for what bolts or spoils, and for courgettes', () => {
    const actual = { plantOut: '2026-05-20' };
    const days = ['2026-06-10', '2026-07-15', '2026-08-30'];
    expect(ranksOn({ cropId: 'lettuce-hearting', actual }, days)).toEqual(days.map(() => 'bolts'));
    expect(ranksOn({ cropId: 'celery', actual }, days)).toEqual(days.map(() => 'spoils'));
    expect(ranksOn({ cropId: 'courgette', actual }, days)).toEqual(days.map(() => 'thirsty'));
  });

  it('begins with the flowers or the head, counted back from when it is ready', () => {
    const calabrese = {
      cropId: 'calabrese',
      methodId: 'plants',
      actual: { plantOut: '2026-05-20' },
    };
    expect(ranksOn(calabrese as Planting, ['2026-06-10', '2026-07-15'])).toEqual(['next', 'heads']);
    // Peas do without until they flower, because water before that goes into leaves.
    const peas = { cropId: 'pea', methodId: 'direct-sow', actual: { sowDirect: '2026-04-10' } };
    expect(ranksOn(peas as Planting, ['2026-05-10', '2026-06-25'])).toEqual(['last', 'pods']);
  });

  it('is over for maincrop potatoes when the tops die back, and not for earlies', () => {
    const potatoes = (cropId: string) =>
      ({ cropId, methodId: 'tubers', actual: { plantOut: '2026-04-20' } }) as unknown as Planting;
    const days = ['2026-05-15', '2026-07-10', '2026-09-20'];
    expect(ranksOn(potatoes('potato-maincrop'), days)).toEqual(['next', 'tubers', 'next']);
    expect(ranksOn(potatoes('potato-first-early'), days.slice(0, 2))).toEqual(['next', 'tubers']);
  });

  it('comes back every year for fruit, until it has been picked', () => {
    const raspberries = { cropId: 'summer-raspberry', actual: { plantOut: '2020-11-20' } };
    const days = ['2026-04-01', '2026-06-20', '2026-07-25', '2026-10-01'];
    expect(ranksOn(raspberries, days)).toEqual(['next', 'fruit', 'fruit', 'next']);
    const picked = { ...raspberries.actual, lastHarvest: '2026-07-20' };
    expect(ranksOn({ ...raspberries, actual: picked }, days)).toEqual([
      'next',
      'fruit',
      'next',
      'next',
    ]);
    // Last year's picking says nothing about this year.
    const lastYear = { ...raspberries.actual, lastHarvest: '2025-07-20' };
    expect(ranksOn({ ...raspberries, actual: lastYear }, days)[2]).toBe('fruit');
  });

  it('is taken to be now for a crop of which nobody knows when it began', () => {
    const tomatoes = { cropId: 'tomato', actual: {}, plan: {} };
    expect(ranksOn(tomatoes, [TODAY])).toEqual(['fruit']);
    expect(dryLife(makePlanting(tomatoes), undefined, TODAY)).toEqual({
      critical: null,
      isHardy: false,
    });
  });

  it('is little for crops that can do without, once they have settled in', () => {
    for (const cropId of ['onion', 'leek', 'winter-squash', 'rhubarb', 'gooseberry']) {
      const life = dryLife(makePlanting({ cropId }), cropOf(cropId), TODAY);
      const rankWhen = (hasSettled: boolean) =>
        priorityOf(life, '2026-07-01', { young: null, hasSettled }).rank;
      expect([cropId, rankWhen(true), rankWhen(false)]).toEqual([cropId, 'last', 'next']);
    }
  });
});

describe('turnOf', () => {
  it('puts what can last behind what cannot', () => {
    const turn = (rank: 'first' | 'next' | 'last', lastsDays: number) =>
      turnOf({ rank, because: null }, lastsDays);
    expect([turn('first', 0), turn('first', 1), turn('first', 4)]).toEqual([0, 0, 1]);
    expect([turn('next', 0), turn('next', 4)]).toEqual([1, 2]);
    expect([turn('last', 0), turn('last', 9)]).toEqual([2, 3]);
    expect(TURNS).toEqual([0, 1, 2, 3]);
  });
});
