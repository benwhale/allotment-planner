import { describe, expect, it } from 'vitest';
import { problemById } from '@/data/problems';
import { crop, planting, plot } from '@/test/drafting';
import type { Harvest, Planting, ProblemLog } from '../types';
import {
  type ResultNames,
  type ResultRecords,
  resistantWords,
  resultDetail,
  resultsUntil,
  resultTitle,
} from '.';

const meta = { createdAt: 0, updatedAt: 0, deletedAt: null, rev: 1 };
const nameOf = (id: string) => problemById(id)?.name;
const names: ResultNames = {
  problem: nameOf,
  cause: ({ problemId }) => (problemId ? nameOf(problemId) : undefined),
};

const sown = (cropId: string, id: string, over: Partial<Planting> = {}): Planting =>
  planting(cropId, 'Bed 1', {
    id,
    seasonYear: 2027,
    actual: { plantOut: '2027-05-20' },
    ...over,
  });
const blight = { failed: true, failedWhy: { cause: 'disease', problemId: 'late-blight' } } as const;
const pick = (plantingId: string, quantity: Harvest['quantity']): Harvest => ({
  ...meta,
  id: `${Math.random()}`,
  plantingId,
  date: '2027-08-01',
  quantity,
});
const trug = { kind: 'rough', size: 'trug' } as const;
const handful = { kind: 'rough', size: 'handful' } as const;
const log = (over: Partial<ProblemLog>): ProblemLog => ({
  ...meta,
  id: `${Math.random()}`,
  plantingId: 'a',
  date: '2027-07-01',
  title: 'Something',
  severity: 2,
  ...over,
});

const resultOf = (cropId: string, records: Partial<ResultRecords>, until = 2027) =>
  resultsUntil(until, plot(records)).get(cropId);
function said(cropId: string, records: Partial<ResultRecords>, until?: number) {
  const result = resultOf(cropId, records, until);
  return result && [resultTitle(result), resultDetail(result, names)];
}

describe('how a crop did', () => {
  it('says that it failed, of what, and which varieties resist that', () => {
    const plantings = [sown('tomato', 'a', blight)];
    expect(said('tomato', { plantings })).toEqual(['Failed in 2027', 'Blight.']);
    const result = resultOf('tomato', { plantings });
    expect(result?.outcome).toBe('failed');
    const words = result ? resistantWords(result, names) : '';
    expect(words).toMatch(/ resists? blight\.$/);
    const resistant = crop('tomato').varieties.filter((v) =>
      v.resistances?.includes('late-blight'),
    );
    expect(resistant.some(({ name }) => words.includes(name))).toBe(true);
  });

  it('does not recommend the variety that failed, or any to who has one already', () => {
    const [first] = crop('tomato').varieties.filter((v) => v.resistances?.includes('late-blight'));
    if (!first) throw new Error('None resists blight');
    const result = resultOf('tomato', {
      plantings: [sown('tomato', 'a', { ...blight, varietyId: first.id })],
    });
    expect(result && resistantWords(result, names, first)).toBe('');
    expect(result && resistantWords(result, names)).not.toContain(first.name);
  });

  it('says so too where nobody knows why, and gives an own reason in its own words', () => {
    const failed = (over: Partial<Planting>) => ({
      plantings: [sown('leek', 'a', { failed: true, ...over })],
    });
    expect(said('leek', failed({}))).toEqual(['Failed in 2027', '']);
    expect(said('leek', failed({ failedWhy: { cause: 'unknown' } }))?.[1]).toBe('');
    const own = { cause: 'other', note: 'a badger dug it up! ' } as const;
    expect(said('leek', failed({ failedWhy: own }))?.[1]).toBe('A badger dug it up.');
  });

  it('tells the varieties apart where only some of them failed', () => {
    const records = {
      plantings: [
        sown('tomato', 'a', { ...blight, varietyName: 'Moneymaker' }),
        sown('tomato', 'b', { varietyName: 'Old Faithful' }),
      ],
      harvests: [pick('b', trug), pick('b', trug)],
    };
    expect(said('tomato', records)).toEqual([
      'Partly failed in 2027',
      '1 of 2 sowings. Blight. Old Faithful came through. Picked twice: 2 trugs.',
    ]);
  });

  it('says which variety failed of what', () => {
    const failedWhy = { cause: 'pest', problemId: 'slugs-and-snails' } as const;
    const plantings = [
      sown('tomato', 'a', { ...blight, varietyName: 'Moneymaker' }),
      sown('tomato', 'b', { failed: true, failedWhy, varietyName: 'Old Faithful' }),
    ];
    expect(said('tomato', { plantings })?.[1]).toBe(
      'Moneymaker: blight. Old Faithful: slugs and snails.',
    );
  });

  it('counts what was picked before it failed', () => {
    const records = { plantings: [sown('tomato', 'a', blight)], harvests: [pick('a', handful)] };
    expect(said('tomato', records)).toEqual([
      'Partly failed in 2027',
      'Blight. Picked once: 1 handful.',
    ]);
  });

  it('did well when it gave plenty, for its number of plants where that is known', () => {
    const plantings = [sown('leek', 'a', { plantCount: 20 })];
    const outcome = (...harvests: Harvest[]) => resultOf('leek', { plantings, harvests })?.outcome;
    expect(outcome(pick('a', trug))).toBe('well');
    expect(outcome(pick('a', handful))).toBe('grown');
    expect(outcome(pick('a', handful), pick('a', handful))).toBe('grown');
    // The middle one of the UK's growers gets 0.95 kg from the ground of twenty leeks.
    expect(outcome(pick('a', { kind: 'g', g: 900 }))).toBe('grown');
    expect(outcome(pick('a', { kind: 'g', g: 1000 }))).toBe('well');
  });

  it('did not do well when it gave far less than so many plants should', () => {
    const of = (cropId: string, plantCount: number | undefined, ...of: Harvest['quantity'][]) =>
      resultOf(cropId, {
        plantings: [sown(cropId, 'a', plantCount === undefined ? {} : { plantCount })],
        harvests: of.map((quantity) => pick('a', quantity)),
      })?.outcome;
    expect(of('potato-maincrop', 9, { kind: 'g', g: 1600 })).toBe('grown');
    expect(of('tomato', 6, { kind: 'g', g: 1600 })).toBe('grown');
    expect(of('potato-maincrop', 30, trug)).toBe('grown');
    expect(of('potato-maincrop', 9, { kind: 'count', n: 5 })).toBe('grown');
    expect(of('tomato', 6, trug, trug)).toBe('well');
    expect(of('courgette', 3, trug)).toBe('well');
    // A few were counted, and that hides nothing of the rest.
    expect(of('leek', 20, { kind: 'g', g: 3000 }, { kind: 'count', n: 5 })).toBe('well');
    expect(of('sweetcorn', 16, trug, trug, { kind: 'count', n: 2 })).toBe('well');
    const some = {
      plantings: [sown('potato-maincrop', 'a', { plantCount: 30 }), sown('potato-maincrop', 'b')],
      harvests: [pick('a', { kind: 'g', g: 1600 })],
    };
    expect(resultOf('potato-maincrop', some)?.outcome).toBe('grown');
    // Nobody knows how many plants gave it.
    expect(of('leek', undefined, { kind: 'g', g: 1600 })).toBe('well');
  });

  it('counts cabbages, cauliflowers, squashes and pumpkins by the head', () => {
    const of = (cropId: string, plantCount: number, n: number) =>
      resultOf(cropId, {
        plantings: [sown(cropId, 'a', { plantCount })],
        harvests: [pick('a', { kind: 'count', n })],
      })?.outcome;
    for (const id of ['summer-cabbage', 'spring-cabbage', 'cauliflower', 'winter-cauliflower']) {
      expect(of(id, 6, 6), id).toBe('well');
      expect(of(id, 6, 3), id).toBe('well');
      expect(of(id, 6, 2), id).toBe('grown');
    }
    // One plant can give two or three of these.
    for (const id of ['winter-squash', 'pumpkin']) {
      expect(of(id, 3, 3), id).toBe('well');
      expect(of(id, 3, 2), id).toBe('grown');
    }
    // One kale plant is picked again and again, so a number of pickings says nothing.
    expect(of('kale', 4, 4)).toBe('grown');
  });

  it('asks no more of what is weighed than the middle grower gets', () => {
    const kale = (g: number) =>
      resultOf('kale', {
        plantings: [sown('kale', 'a', { plantCount: 4 })],
        harvests: [pick('a', { kind: 'g', g })],
      })?.outcome;
    expect(kale(600)).toBe('grown');
    expect(kale(700)).toBe('well');
  });

  it('leaves out who may fail yet', () => {
    const records = {
      plantings: [
        sown('tomato', 'a', { ...blight, varietyName: 'Moneymaker' }),
        sown('tomato', 'b', { varietyName: 'Old Faithful', actual: { sowIndoors: '2027-04-01' } }),
      ],
    };
    expect(said('tomato', records)?.[1]).toBe('1 of 2 sowings. Blight.');
  });

  it('counts what goes by number, and what is lifted by its plants', () => {
    const cobs = { plantings: [sown('sweetcorn', 'a', { plantCount: 16 })] };
    const count = (n: number) => ({ harvests: [pick('a', { kind: 'count', n })] });
    expect(resultOf('sweetcorn', { ...cobs, ...count(15) })?.outcome).toBe('well');
    expect(resultOf('sweetcorn', { ...cobs, ...count(3) })?.outcome).toBe('grown');
    const leeks = { plantings: [sown('leek', 'a', { plantCount: 20 })] };
    expect(said('leek', { ...leeks, ...count(12) })).toEqual([
      'Did well in 2027',
      'Picked once: 12 in all.',
    ]);
    const courgettes = { plantings: [sown('courgette', 'a', { plantCount: 3 })] };
    expect(resultOf('courgette', { ...courgettes, ...count(2) })?.outcome).toBe('grown');
  });

  it('names the trouble it had, the worst first, and that keeps it from having done well', () => {
    const records = {
      plantings: [sown('leek', 'a')],
      harvests: [pick('a', trug)],
      problemLogs: [
        log({ title: 'Slugs' }),
        log({ title: 'Leek rust', problemId: 'leek-rust', severity: 3 }),
        log({ title: 'A few holes', severity: 1 }),
      ],
    };
    expect(said('leek', records)).toEqual([
      'Grown in 2027',
      `Picked once: 1 trug. Trouble with ${nameOf('leek-rust')?.toLowerCase()} and slugs.`,
    ]);
  });

  it('does not say the cause of a failure twice', () => {
    const problemLogs = [log({ title: 'Blight', problemId: 'late-blight', severity: 3 })];
    const plantings = [sown('tomato', 'a', blight)];
    expect(said('tomato', { plantings, problemLogs })?.[1]).toBe('Blight.');
  });

  it('goes by the last season with anything to tell, and remembers that it failed before', () => {
    const plantings = [
      sown('tomato', 'a', blight),
      sown('tomato', 'b', { ...blight, seasonYear: 2026 }),
      sown('tomato', 'c', { seasonYear: 2028 }),
    ];
    expect(said('tomato', { plantings }, 2028)).toEqual([
      'Failed in 2027',
      'Blight. It failed in 2026 as well.',
    ]);
    expect(said('tomato', { plantings }, 2026)?.[0]).toBe('Failed in 2026');
    const harvests = [pick('a', trug)];
    const better = [sown('tomato', 'a'), ...plantings.slice(1)];
    expect(said('tomato', { plantings: better, harvests })).toEqual([
      'Did well in 2027',
      'Picked once: 1 trug. It failed in 2026.',
    ]);
  });

  it('has nothing to say of what was never started, stays for years or has no record', () => {
    expect(resultOf('leek', { plantings: [sown('leek', 'a', { actual: {} })] })).toBeUndefined();
    const plan = { plantOut: { from: '2027-06-01', to: '2027-06-20' } };
    for (const actual of [{}, { clear: '2027-07-01' }]) {
      const skipped = sown('leek', 'a', { plan, actual, failed: true });
      expect(resultOf('leek', { plantings: [skipped] })).toBeUndefined();
    }
    // Of a year before the app only the end is known.
    const stillThere = { lastHarvest: { from: '2027-07-01', to: '2027-07-20' } };
    for (const was of [{}, stillThere]) {
      const old = sown('leek', 'a', { plan: was, actual: { clear: '2027-07-01' }, failed: true });
      expect(resultOf('leek', { plantings: [old] })?.outcome).toBe('failed');
    }
    expect(resultOf('leek', { plantings: [sown('leek', 'a')] })).toBeUndefined();
    const harvests = [pick('a', trug)];
    expect(resultOf('rhubarb', { plantings: [sown('rhubarb', 'a')], harvests })).toBeUndefined();
  });
});
