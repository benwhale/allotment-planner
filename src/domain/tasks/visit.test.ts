import { describe, expect, it } from 'vitest';
import type { Task } from '../types';
import type { Agenda } from './agenda';
import { agenda } from './agenda';
import { jobMinutes, unitsInTime, wateringMinutes } from './effort';
import type { PlotNames } from './names';
import { aBed, library } from './test-plot';
import {
  aboutMinutes,
  hasChoice,
  leftForLater,
  onlyPicked,
  planVisit,
  type VisitDay,
  visitLeft,
  visitWords,
  waitWords,
} from './visit';

const TODAY = '2027-06-16';
const can = { soil: 'loam', wateringMethod: 'can', canLitres: 10, hoseLitresPerMin: 15 } as const;
const noWater = { units: 0, urgentUnits: 0 };
const records = {
  beds: [aBed('1'), aBed('big', { shape: { type: 'rect', x: 0, y: 0, w: 1000, h: 300 } })],
  plantings: [],
  library,
};

/** The crops of these jobs, by their planting: one that is picked over, and one that stands. */
const styles: Record<string, string> = {};
for (const id of ['courgette', 'runner-bean', 'leek', 'parsnip', 'carrot', 'garlic', 'onion']) {
  const style = library.crop(id)?.harvest.style;
  if (style) styles[style] ??= id;
}
const names: PlotNames = {
  bed: (id) => `Bed ${id}`,
  tree: () => undefined,
  crop: ({ plantingId }) => library.crop(plantingId ?? ''),
};

const job = (key: string, over: Partial<Task> = {}): Task => ({
  key,
  kind: 'custom',
  title: key,
  window: { from: '2027-06-10', to: TODAY },
  reasons: [],
  ...over,
});
const LATER = { from: '2027-06-10', to: '2027-07-10' };

const day = (tasks: Task[], over: Partial<VisitDay> = {}): VisitDay => ({
  agenda: agenda(tasks, [], TODAY, names),
  frost: null,
  water: noWater,
  ...over,
});
const plan = (of: VisitDay, minutes: number) => planVisit(of, minutes, TODAY, names, records, can);
const waits = (all: Agenda, keys: string[], passed: string[]) =>
  new Map(
    leftForLater(all, { keys: new Set(keys), passed: new Set(passed) }, TODAY, names, records).map(
      ({ job, why }) => [job.id, why],
    ),
  );

describe('how long a job takes', () => {
  it('goes by the size of the ground, and adds up over beds', () => {
    const sow = (bedId: string) => job(bedId, { kind: 'sow-direct', bedId });
    // 5 minutes and 4 for each of 3.6 m², and for each of 30.
    expect(jobMinutes({ tasks: [sow('1')] }, records)).toBe(20);
    expect(jobMinutes({ tasks: [sow('big')] }, records)).toBe(125);
    expect(jobMinutes({ tasks: [sow('1'), sow('big')] }, records)).toBe(145);
  });

  it('counts cans, and minutes with the hose, but not the time that a drip line runs', () => {
    expect(wateringMinutes(10, can)).toBe(15);
    expect(wateringMinutes(10, { wateringMethod: 'hose' })).toBe(10);
    expect(wateringMinutes(90, { wateringMethod: 'drip' })).toBe(2);
    expect(wateringMinutes(0, { wateringMethod: 'drip' })).toBe(0);
    expect(unitsInTime(15, can)).toBe(10);
    expect(unitsInTime(1, { wateringMethod: 'drip' })).toBe(0);
  });
});

describe('what there is time for', () => {
  it('takes what is due before what has weeks to go, whatever the order of the list', () => {
    const of = day([job('weeks', { window: LATER }), job('due'), job('due too')]);
    expect(plan(of, 30).keys).toEqual(['due', 'due too']);
    expect(plan(of, 60).keys).toEqual(['due', 'due too', 'weeks']);
  });

  it('picks what stops cropping first', () => {
    const plantingId = styles['pick-over'];
    expect(plantingId).toBeDefined();
    const beans = job('beans', {
      kind: 'harvest',
      window: LATER,
      ...(plantingId && { plantingId }),
    });
    expect(plan(day([job('due'), beans]), 10).keys).toEqual(['beans']);
  });

  it('goes on to a shorter job when one does not fit', () => {
    const long = job('long', { kind: 'sow-direct', bedId: 'big' });
    expect(plan(day([long, job('short')]), 30).keys).toEqual(['short']);
  });

  it('keeps a last chance and water that cannot wait, however little time there is', () => {
    const last = job('last', { kind: 'sow-direct', bedId: 'big', lastChance: '2027-06-18' });
    const of = day([last, job('due')], { water: { units: 40, urgentUnits: 20 } });
    expect(plan(of, 30)).toEqual({ keys: ['last'], passed: ['due'], waterUnits: 20 });
  });

  it('gives the rest of the water the time that is left, and not all or nothing', () => {
    const of = day([job('due')], { water: { units: 40, urgentUnits: 10 } });
    // 60 less 15 for what is urgent and 15 for the job is 20 cans.
    expect(plan(of, 60)).toEqual({ keys: ['due'], passed: [], waterUnits: 30 });
  });

  it('waters before it does what has weeks to go', () => {
    const of = day([job('weeks', { window: LATER })], { water: { units: 20, urgentUnits: 0 } });
    expect(plan(of, 30)).toEqual({ keys: [], passed: ['weeks'], waterUnits: 20 });
  });

  it('keeps time to cover plants tonight, but not for a frost later on', () => {
    const plants = ['1', '2', '3'].map((bedId) => ({ bedId }) as never);
    const of = (when: 'tonight' | 'later') => day([job('due')], { frost: { when, plants } });
    expect(plan(of('tonight'), 20).keys).toEqual([]);
    expect(plan(of('later'), 20).keys).toEqual(['due']);
  });

  it('leaves out what is not done on the plot, and what has yet to start', () => {
    const soon = { from: '2027-06-20', to: '2027-06-30' };
    const of = day([
      job('pots', { kind: 'sow-indoors', plantingId: 'carrot' }),
      job('soon', { window: soon }),
    ]);
    expect(plan(of, 120).keys).toEqual([]);
    expect(hasChoice(of)).toBe(false);
    expect(hasChoice(day([job('one'), job('two')]))).toBe(true);
  });
});

describe('what is left for another day', () => {
  it('says why for each', () => {
    const leeks = styles.stand;
    expect(leeks).toBeDefined();
    const of = day([
      job('done today'),
      job('no room'),
      job('new'),
      job('weeks', { window: LATER }),
      job('any time', { window: { from: TODAY, to: '2028-06-15' } }),
      job('pots', { kind: 'sow-indoors', plantingId: 'carrot' }),
      job('leeks', { kind: 'harvest', window: LATER, ...(leeks && { plantingId: leeks }) }),
    ]);
    const why = waits(of.agenda, ['done today'], ['no room']);
    expect(Object.fromEntries(why)).toEqual({
      'no room': { kind: 'no-room', minutes: 15 },
      new: { kind: 'new' },
      weeks: { kind: 'until', date: '2027-07-10' },
      'any time': { kind: 'any-time' },
      pots: { kind: 'indoors' },
      leeks: { kind: 'keeps' },
    });
    expect(waitWords({ kind: 'until', date: '2027-07-10' })).toBe(
      'There is time until Sat 10 Jul.',
    );
    expect(waitWords({ kind: 'no-room', minutes: 15 })).toBe(
      'It takes about 15 minutes, and there is no room for that.',
    );
  });
});

describe('what it comes to', () => {
  it('counts what is left of what was picked', () => {
    const { agenda: all } = day([job('a'), job('b'), job('c')]);
    const picked = onlyPicked(all, new Set(['a', 'b']));
    const left = visitLeft(picked, null, { beds: 2, units: 10, urgentUnits: 10 }, records, can);
    expect(left).toEqual({
      isFrost: false,
      beds: 2,
      jobs: 2,
      crops: 0,
      minutes: 45,
      canWait: true,
    });
    expect(visitWords(left, 60)).toBe('Watering 2 beds and 2 jobs take about 45 minutes.');
    expect(visitWords(left, 30)).toMatch(/ That is more than you have\.$/);
    expect(visitWords({ ...left, canWait: false }, 30)).toMatch(/, but none of it should wait\.$/);
  });

  it('says it in hours, and when it is all done', () => {
    expect(aboutMinutes(80)).toBe('about 1 hour 20 minutes');
    expect(aboutMinutes(120)).toBe('about 2 hours');
    expect(aboutMinutes(2)).toBe('about 5 minutes');
    const nothing = { isFrost: false, beds: 0, jobs: 0, crops: 0, minutes: 0, canWait: false };
    expect(visitWords(nothing, 60)).toBe('That was all. Choose again if you have longer.');
  });
});
