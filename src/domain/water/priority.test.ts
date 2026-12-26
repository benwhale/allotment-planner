import { describe, expect, it } from 'vitest';
import { builtInCatalogue } from '../../data/crops';
import type { Crop, ISODate, Observation, Planting } from '../types';
import { makePlanting, meta } from './fixtures/build';
import { dryLife, priorityOf, TURNS, turnOf } from './priority';
import type { Standing } from './season';

const TODAY = '2026-07-15';
const cropOf = (id: string) => builtInCatalogue.crop(id) as Crop;

type Grown = Partial<Planting> & Pick<Planting, 'cropId'>;

/** Its rank on some days, for a planting that has settled in. */
function ranksOn(over: Grown, dates: readonly ISODate[], standing?: Standing) {
  const life = dryLife(makePlanting(over), cropOf(over.cropId), TODAY, standing);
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
    for (const cropId of ['celery', 'turnip', 'kohlrabi']) {
      expect(ranksOn({ cropId, actual }, days.slice(0, 2))).toEqual(['spoils', 'spoils']);
    }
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

  const maincrop: Grown = {
    cropId: 'potato-maincrop',
    methodId: 'tubers',
    actual: { plantOut: '2026-04-20' },
  };

  it('is there for potatoes from two weeks before the flowers until the tops die back', () => {
    // They are ready from 24 August to 21 September, at least ten days after the tops die back, and
    // the flowers come up to eleven weeks before that.
    const days = ['2026-05-24', '2026-05-25', '2026-07-31', '2026-08-20', '2026-09-10'];
    expect(ranksOn(maincrop, [...days, '2026-09-11'])).toEqual([
      'next',
      'tubers',
      'tubers',
      'tubers',
      'tubers',
      'next',
    ]);
  });

  it('goes by what somebody saw, for the planting that they saw it of', () => {
    const planting = { ...makePlanting(maincrop), id: 'maincrop' };
    const saw = (milestone: 'first-flower' | 'dying-back', over: Partial<Observation> = {}) => ({
      observations: [{ ...meta(), plantingId: 'maincrop', date: '2026-08-12', milestone, ...over }],
    });
    const [before, after] = ['2026-08-11', '2026-08-12'];
    const days = [before, after];
    expect(ranksOn(planting, days, saw('dying-back'))).toEqual(['tubers', 'next']);
    // Not yet, or not these.
    for (const over of [{ notYet: true }, { plantingId: 'another' }]) {
      expect(ranksOn(planting, days, saw('dying-back', over))).toEqual(['tubers', 'tubers']);
    }
    // They would have been over on 11 September. This gives them another week.
    const notYet = saw('dying-back', { date: '2026-09-09', notYet: true });
    expect(ranksOn(planting, ['2026-09-15', '2026-09-16'], notYet)).toEqual(['tubers', 'next']);
    const late = saw('first-flower', { date: '2026-07-10' });
    expect(ranksOn(planting, ['2026-06-25', '2026-06-26'], late)).toEqual(['next', 'tubers']);
  });

  const peas: Grown = {
    cropId: 'pea',
    methodId: 'direct-sow',
    actual: { sowDirect: '2026-04-01' },
  };
  /** The same planting, with a line in the harvest log for each of these days. */
  const pickedOn = (over: Grown, dates: readonly ISODate[], days: readonly ISODate[]) =>
    ranksOn({ ...over, id: 'picked' }, days, {
      harvests: [...dates.map((date) => ({ plantingId: 'picked', date })), OF_ANOTHER],
    });
  const OF_ANOTHER = { plantingId: 'another', date: '2026-09-30' };

  it('is over when the last of it must have been picked', () => {
    // Ready from 24 June to 22 July, and then for about 18 days.
    expect(ranksOn(peas, ['2026-08-09', '2026-08-10', '2026-09-10'])).toEqual([
      'pods',
      'last',
      'last',
    ]);
    const earlies: Grown = {
      cropId: 'potato-first-early',
      methodId: 'tubers',
      actual: { plantOut: '2026-04-01' },
    };
    expect(ranksOn(earlies, ['2026-07-30', '2026-10-01'])).toEqual(['tubers', 'next']);
  });

  it('goes on for as long as it is being picked', () => {
    const everyThird = ['06-24', '06-27', '06-30', '07-03', '07-06', '07-09', '07-12'];
    const log = everyThird.map((date) => `2026-${date}`);
    // Two days after the last picking there is more to come. After a week there may not be, but as
    // long as nobody says so it gets its water with the rest.
    const days = ['2026-07-14', '2026-07-19', '2026-07-20', '2026-08-09', '2026-08-10'];
    expect(pickedOn(peas, log, days)).toEqual(['pods', 'pods', 'next', 'next', 'last']);
    const late = ['2026-08-14', '2026-08-21', '2026-08-22'];
    expect(pickedOn(peas, ['2026-07-10', '2026-08-14'], late)).toEqual(['pods', 'pods', 'last']);
  });

  it('goes by the first picking when nothing was noted after that', () => {
    const days = ['2026-07-12', '2026-07-13'];
    expect(pickedOn(peas, ['2026-06-24'], days)).toEqual(['pods', 'next']);
    // Whoever ticked it off says as much.
    const ticked = { ...peas.actual, firstHarvest: '2026-06-24' };
    expect(ranksOn({ ...peas, actual: ticked }, days)).toEqual(['pods', 'next']);
    // A few that were ready long before the rest say nothing about the rest.
    expect(pickedOn(peas, ['2026-06-10'], ['2026-06-10', ...days])).toEqual([
      'pods',
      'pods',
      'next',
    ]);
  });

  it('is not cut short by a few that were taken early', () => {
    const days = ['2026-08-07', '2026-09-10', '2026-09-11'];
    const usual = ['tubers', 'tubers', 'next'];
    expect(ranksOn(maincrop, days)).toEqual(usual);
    for (const date of ['2026-07-20', '2026-08-05']) {
      expect(pickedOn(maincrop, [date], days), date).toEqual(usual);
      const ticked = { ...maincrop.actual, firstHarvest: date };
      expect(ranksOn({ ...maincrop, actual: ticked }, days), date).toEqual(usual);
    }
    const pumpkins: Grown = {
      cropId: 'pumpkin',
      methodId: 'plants',
      actual: { plantOut: '2026-06-01' },
    };
    const autumn = ['2026-08-21', '2026-09-20', '2026-09-21'];
    expect(pickedOn(pumpkins, ['2026-08-20'], autumn)).toEqual(['next', 'next', 'last']);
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
    // They are still being picked, later than is usual.
    const late = ['2026-08-16', '2026-08-23', '2026-08-24'];
    expect(ranksOn(raspberries, late)).toEqual(['next', 'next', 'next']);
    expect(pickedOn(raspberries, ['2026-07-10', '2026-08-16'], late)).toEqual([
      'fruit',
      'fruit',
      'next',
    ]);
  });

  it('comes at the usual time for a crop of which nobody knows when it began', () => {
    const [spring, summer, autumn] = ['2026-04-15', TODAY, '2026-11-15'];
    const unknown = (cropId: string, methodId: Planting['methodId'], days: ISODate[] = []) =>
      ranksOn({ cropId, methodId, actual: {}, plan: {} }, [spring, summer, autumn, ...days]);
    expect(unknown('tomato', 'indoor-sow')).toEqual(['next', 'fruit', 'next']);
    // On 1 October only the very last peas are still in pod.
    expect(unknown('pea', 'direct-sow', ['2026-10-01'])).toEqual(['last', 'pods', 'last', 'next']);
    const courgettes = { cropId: 'courgette', methodId: 'plants', actual: {}, plan: {} } as Grown;
    expect(pickedOn(courgettes, ['2026-07-01'], ['2026-07-02', '2026-08-30'])).toEqual([
      'thirsty',
      'thirsty',
    ]);
    // Planted in one year and ready in the next.
    expect(unknown('spring-cabbage', 'autumn-plants')).toEqual(['heads', 'next', 'next']);
  });

  it('is not known of a crop that is no longer in the library', () => {
    const life = dryLife(makePlanting({ cropId: 'gone' }), undefined, TODAY);
    const settled = { young: null, hasSettled: true };
    expect(priorityOf(life, TODAY, settled)).toEqual({ rank: 'next', because: null });
  });

  it('is little for crops that can do without, once they have settled in', () => {
    for (const cropId of ['onion', 'leek', 'rhubarb', 'apple', 'thyme']) {
      const life = dryLife(makePlanting({ cropId }), cropOf(cropId), TODAY);
      const rankWhen = (hasSettled: boolean) =>
        priorityOf(life, '2026-07-01', { young: null, hasSettled }).rank;
      expect([cropId, rankWhen(true), rankWhen(false)]).toEqual([cropId, 'last', 'next']);
    }
  });

  it('is more while squash and currants flower and swell their fruit', () => {
    const actual = { plantOut: '2026-06-01' };
    const days = ['2026-06-10', '2026-08-07', '2026-09-20', '2026-09-21'];
    for (const cropId of ['pumpkin', 'winter-squash']) {
      const squash: Grown = { cropId, methodId: 'plants', actual };
      expect(ranksOn(squash, days), cropId).toEqual(['last', 'next', 'next', 'last']);
    }
    const marrows: Grown = { cropId: 'marrow', methodId: 'plants', actual };
    expect(ranksOn(marrows, ['2026-06-20', '2026-09-30'])).toEqual(['last', 'next']);
    const bushes: Grown = { cropId: 'blackcurrant', actual: { plantOut: '2020-11-20' } };
    expect(ranksOn(bushes, ['2026-04-01', '2026-05-20', '2026-08-11'])).toEqual([
      'last',
      'next',
      'last',
    ]);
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
