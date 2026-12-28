import { describe, expect, it } from 'vitest';
import { daysBetween } from '@/domain/dates';
import { editWindow, logStage, type MovableStage, resetWindow } from '@/domain/schedule';
import { leek, lettuce, rhubarb, runnerBean, tomato } from '@/domain/schedule/test-crops';
import type { Planting } from '@/domain/types';
import type { Grown, Series } from './grown';
import {
  canMove,
  dateProblem,
  effectWords,
  movedAlong,
  planProblem,
  type Step,
  shifted,
  startAfter,
  startsAhead,
  stepDue,
  stepsOf,
} from './steps';
import { aGrown, toBeCleared } from './test-grown';

const labels = (grown: Grown, today: string) => stepsOf(grown, today).map((s) => s.label);
const stepOf = (grown: Grown, today: string, stage: string) =>
  stepsOf(grown, today).find((s) => s.stage === stage) as Step;

describe('the steps of a planting', () => {
  it('names each by what there is to do, and once it is done by that', () => {
    expect(labels(aGrown('2027-01-05'), '2027-01-05')).toEqual([
      'Sow indoors',
      'Start hardening off',
      'Plant out',
      'Start lifting',
      'Finish lifting',
      'Clear the ground',
    ]);
    const sown = aGrown('2027-03-10', leek, { actual: { sowIndoors: '2027-02-20' } });
    expect(stepOf(sown, '2027-03-10', 'sowIndoors')).toMatchObject({
      label: 'Sown indoors',
      state: 'done',
      when: 'Sat 20 Feb',
    });
  });

  it('gives the days for a job, and says roughly when the crop decides', () => {
    const today = '2027-01-05';
    const grown = aGrown(today);
    expect(stepOf(grown, today, 'sowIndoors').when).toMatch(/^\d+ (\w+ )?to \d+ \w+$/);
    expect(stepOf(grown, today, 'firstHarvest').when).toMatch(/^(early|mid|late) \w+ to /);
  });

  it('says when a step before the last one that was done has no date', () => {
    const planted = aGrown('2027-06-10', leek, { actual: { plantOut: '2027-06-02' } });
    expect(stepOf(planted, '2027-06-10', 'sowIndoors')).toMatchObject({
      label: 'Sown indoors',
      state: 'skipped',
      when: 'Not noted',
      isUnnoted: true,
    });
    // Pricking out was only passed over. Nothing says that it was done, and it can be done today.
    const sown = aGrown('2027-05-20', tomato, { actual: { sowIndoors: '2027-03-20' } });
    const missed = stepOf(sown, '2027-05-20', 'prickOut');
    expect(missed).toMatchObject({ label: 'Prick out', state: 'skipped', when: 'Not noted' });
    expect(missed.isUnnoted).toBeUndefined();
  });
});

describe('the steps of a crop that is picked every year', () => {
  const planted = { plan: {}, actual: { plantOut: '2024-03-10' } };
  const on = (today: string, over: Partial<Planting> = planted) => {
    const grown = aGrown(today, rhubarb, over);
    return { steps: stepsOf(grown, today), due: stepDue(grown, today) };
  };
  const picking = { stage: 'firstHarvest', label: 'Start pulling' };

  it('are to pick it in its next season, and to clear it one day', () => {
    expect(on('2026-12-24').steps).toMatchObject([
      { stage: 'plantOut', state: 'done', when: 'Mar 2024' },
      { ...picking, when: 'early Apr to mid Jul' },
      { stage: 'clear', label: 'Clear the ground', when: 'Not planned', isPlanned: false },
    ]);
    // Next year's, once this year's is over.
    expect(on('2027-08-01').steps[1]).toMatchObject({
      ...picking,
      window: { from: '2028-04-01', to: '2028-07-15' },
    });
  });

  it('are never late, however long ago the first season was', () => {
    expect(on('2026-12-24').due).toBeUndefined();
    expect(on('2027-03-17').due).toBeUndefined();
    const season = { from: '2027-04-01', to: '2027-07-15' };
    for (const today of ['2027-03-20', '2027-05-10', '2027-07-15']) {
      expect(on(today).due, today).toMatchObject({ ...picking, window: season });
    }
    expect(on('2027-07-16').due).toBeUndefined();
  });

  it('keep the day of the first picking', () => {
    const { steps, due } = on('2027-05-10', {
      plan: {},
      actual: { ...planted.actual, firstHarvest: '2025-04-20' },
    });
    expect(steps[1]).toMatchObject({ state: 'done', label: 'First pulled' });
    expect(due).toBeUndefined();
  });

  it('stop at a clearing that is planned', () => {
    const until = (day: string, today: string, actual: Planting['actual'] = planted.actual) =>
      on(today, toBeCleared(day, rhubarb, actual));
    const clearing = { stage: 'clear', state: 'next', label: 'Clear the ground', when: '1 Mar' };
    // It is gone before there is anything to pull, so nobody is asked about the pulling.
    expect(until('2027-03-01', '2026-12-24').steps).toMatchObject([
      { stage: 'plantOut', state: 'done' },
      clearing,
    ]);
    expect(until('2027-03-01', '2026-12-24').due).toBeUndefined();
    expect(until('2027-03-01', '2027-02-20').due).toMatchObject(clearing);
    expect(until('2027-03-01', '2027-05-10').due).toMatchObject(clearing);

    // A last season comes first, whether or not the pulling was ever noted.
    const last = until('2027-06-10', '2027-05-10');
    expect(last.steps[1]).toMatchObject({ ...picking, when: 'early Apr to early Jun' });
    expect(last.due).toMatchObject(picking);
    expect(until('2027-06-10', '2027-06-01').due).toMatchObject({ stage: 'clear' });
    const noted = { ...planted.actual, firstHarvest: '2025-04-20' };
    expect(until('2027-06-10', '2027-05-10', noted).due).toBeUndefined();
    expect(until('2027-06-10', '2027-06-01', noted).due).toMatchObject({ stage: 'clear' });
  });

  it('are the same for what was always there, and its start can still be told', () => {
    const { steps, due } = on('2027-05-10', { plan: {}, actual: {} });
    expect(steps).toMatchObject([
      { stage: 'plantOut', state: 'skipped', label: 'Planted', when: 'Not noted' },
      { ...picking, state: 'next', window: { from: '2027-04-01', to: '2027-07-15' } },
      { stage: 'clear', when: 'Not planned', isPlanned: false },
    ]);
    expect(due).toMatchObject(picking);
    const pulled = on('2027-05-10', { plan: {}, actual: { firstHarvest: '2027-04-20' } });
    expect(pulled.steps.map((s) => s.state)).toEqual(['skipped', 'done', 'later']);
    expect(pulled.due).toBeUndefined();
  });

  it.each([
    ['old', planted.actual, '2027-04-01'],
    ['new', { plantOut: '2026-11-15' }, '2028-04-01'],
    ['long established', {}, '2027-04-01'],
  ])('can put off the season of %s plants, and take that back', (_, actual, usual) => {
    const today = '2026-12-24';
    const grown = aGrown(today, rhubarb, { plan: {}, actual });
    const { window } = stepOf(grown, today, 'firstHarvest');
    expect(window.from).toBe(usual);
    const putOffTo = (day: string) => {
      const asked = shifted(window, daysBetween(window.from, day));
      const change = editWindow(grown.planting, 'firstHarvest', asked, grown.ctx);
      expect(startAfter(grown, change, 'firstHarvest', today)).toBe(
        day < '2028-07-15' ? day : '2029-04-01',
      );
      return aGrown(today, rhubarb, { ...change, actual });
    };
    putOffTo('2028-05-10');
    // On this day there is nothing to pull, so it stands for the season after it.
    const off = putOffTo('2028-08-10');
    const step = stepOf(off, today, 'firstHarvest');
    expect(canMove(step)).toBe(true);
    expect(step.reset?.todo).toBe('Use the suggested date');
    const back = { ...resetWindow(off.planting, 'firstHarvest', off.ctx), actual };
    expect(stepOf(aGrown(today, rhubarb, back), today, 'firstHarvest')).toMatchObject({ window });

    // Once that season is over, the next one comes round by itself again.
    const later = stepOf(aGrown('2030-01-10', rhubarb, off.row), '2030-01-10', 'firstHarvest');
    expect(later).toMatchObject({ window: { from: '2030-04-01' }, reset: undefined });
  });

  it('do not have a job for plants that never went in', () => {
    const plan = {
      plantOut: { from: '2027-01-10', to: '2027-03-31' },
      clear: { from: '2027-10-01', to: '2027-10-01' },
    };
    const never = aGrown('2027-09-20', rhubarb, { plan, pinned: [{ stage: 'clear', sooner: 0 }] });
    expect(never.expectation.lapsed).toBe(true);
    expect(stepDue(never, '2027-09-20')).toBeUndefined();
  });

  it('do not have clearing among them before it is in the ground', () => {
    const plan = { plantOut: { from: '2027-01-10', to: '2027-03-31' } };
    expect(on('2027-01-05', { plan }).steps.map((s) => s.stage)).not.toContain('clear');
  });
});

describe('the step to tick next', () => {
  it('is offered from two weeks before it is due, and for as long as it waits', () => {
    const due = (today: string) => stepDue(aGrown(today), today)?.stage;
    const { from } = stepOf(aGrown('2027-01-05'), '2027-01-05', 'sowIndoors').window;
    expect(due('2027-01-05')).toBeUndefined();
    expect(due(shifted({ from, to: from }, -15).from)).toBeUndefined();
    expect(due(shifted({ from, to: from }, -14).from)).toBe('sowIndoors');
    expect(due(shifted({ from, to: from }, 10).from)).toBe('sowIndoors');
  });

  it('is never the end of the picking, which nobody can tell in advance', () => {
    const actual = { sowDirect: '2027-04-10', firstHarvest: '2027-06-20' };
    const picking = aGrown('2027-07-20', lettuce, { actual });
    expect(picking.expectation.next?.stage).toBe('lastHarvest');
    expect(stepDue(picking, '2027-07-20')).toBeUndefined();
  });
});

describe('moving a step', () => {
  const today = '2027-01-05';
  const only = (day: string) => ({ from: day, to: day });
  const problemOf = (grown: Grown, step: Step, day: string, now: string) => {
    const change = editWindow(grown.planting, step.stage as MovableStage, only(day), grown.ctx);
    return planProblem(grown, step, day, change, now);
  };

  it('works for what is still to come, but not for what follows from the other steps', () => {
    const sown = aGrown('2027-03-10', leek, { actual: { sowIndoors: '2027-02-20' } });
    const movable = stepsOf(sown, '2027-03-10').filter(canMove);
    expect(movable.map((s) => s.stage)).toEqual([
      'plantOut',
      'firstHarvest',
      'lastHarvest',
      'clear',
    ]);
  });

  it('refuses a day that has gone by, unless that is the plan as it stands', () => {
    const late = '2027-03-20';
    const grown = aGrown(late);
    const step = stepOf(grown, late, 'sowIndoors');
    expect(step.window.from < late).toBe(true);
    expect(problemOf(grown, step, step.window.from, late)).toBeUndefined();
    expect(problemOf(grown, step, '2027-03-19', late)).toContain('gone by');
    expect(problemOf(grown, step, late, late)).toBeUndefined();
  });

  it.each([
    ['planted', { plantOut: '2025-03-10' }],
    ['always there', {}],
  ])('refuses a season that comes after the clearing of what was %s', (_, actual) => {
    const stays = aGrown(today, rhubarb, { plan: {}, actual });
    const goes = aGrown(today, rhubarb, toBeCleared('2027-10-01', rhubarb, actual));
    const says = (grown: Grown, day: string) =>
      problemOf(grown, stepOf(grown, today, 'firstHarvest'), day, today);
    // It is pulled until mid July, so these are for the season of 2028.
    for (const day of ['2027-09-01', '2028-06-10']) {
      expect(says(stays, day)).toBeUndefined();
      expect(says(goes, day)).toBe(
        'The ground is cleared on Fri 1 Oct, before that season. Change that day first.',
      );
    }
    for (const day of ['2027-04-20', '2027-07-01']) expect(says(goes, day)).toBeUndefined();
    // The other way round it is up to the user: the season gives way to the day for clearing.
    const put = editWindow(goes.planting, 'firstHarvest', only('2027-07-01'), goes.ctx);
    const late = aGrown(today, rhubarb, { ...put, actual });
    expect(problemOf(late, stepOf(late, today, 'clear'), '2027-02-01', today)).toBeUndefined();
  });

  it('offers the suggested date again for a step that follows from others', () => {
    const grown = aGrown(today);
    const moved = (stage: MovableStage) => {
      const { due } = grown.expectation.get(stage) ?? { due: { from: today, to: today } };
      const change = editWindow(grown.planting, stage, shifted(due, 9), grown.ctx);
      return stepOf(aGrown(today, leek, change), today, stage);
    };
    expect(stepOf(grown, today, 'plantOut').reset).toBeUndefined();
    expect(moved('plantOut').reset).toEqual({
      todo: 'Use the suggested date',
      said: 'Back to the suggested date',
    });
    // The first step does not follow from anything.
    expect(moved('sowIndoors').window).not.toEqual(stepOf(grown, today, 'sowIndoors').window);
    expect(moved('sowIndoors').reset).toBeUndefined();
  });

  it('offers to take away the day for clearing what would otherwise stay', () => {
    const change = toBeCleared('2027-09-01', rhubarb, { plantOut: '2024-03-10' });
    expect(stepOf(aGrown(today, rhubarb, change), today, 'clear')).toMatchObject({
      isPlanned: true,
      window: { from: '2027-09-01', to: '2027-09-01' },
      reset: { todo: 'Take the date away', said: 'It stays for now' },
    });
  });

  it('says what a later sowing does to the harvest', () => {
    const grown = aGrown(today, runnerBean);
    const [sow] = stepsOf(grown, today).filter(canMove);
    if (!sow) throw new Error('Nothing to move');
    const moved = editWindow(grown.planting, sow.stage, shifted(sow.window, 35), grown.ctx);
    const [before, after] = [{}, moved].map((change) => effectWords(grown, change, today));
    expect(before).toMatch(/^Ready to pick from about (early|mid|late) \w+\.$/);
    expect(after).toMatch(/^Ready to pick from about (early|mid|late) \w+\.$/);
    expect(after).not.toBe(before);
  });

  it('has nothing to say about a harvest that has begun, or once it is cleared', () => {
    const actual = { sowDirect: '2027-04-10', firstHarvest: '2027-06-20' };
    const picking = aGrown('2027-07-20', lettuce, { actual });
    const cleared = logStage(picking.planting, 'clear', '2027-07-19', lettuce);
    expect(effectWords(picking, cleared, '2027-07-20')).toBeUndefined();
    const gone = logStage({ actual: {} }, 'clear', today, rhubarb);
    expect(effectWords(aGrown(today, rhubarb, { plan: {} }), gone, today)).toBeUndefined();
  });

  it('says what a date does to the season of what is picked every year', () => {
    const grown = aGrown(today, rhubarb, { plan: {}, actual: { plantOut: '2024-03-10' } });
    const says = (stage: MovableStage, day: string) => {
      return effectWords(grown, editWindow(grown.planting, stage, only(day), grown.ctx), today);
    };
    expect(says('firstHarvest', '2027-05-10')).toBe('The season is then early May to mid Jul.');
    // It cannot start before there is anything to pull.
    expect(says('firstHarvest', '2027-02-10')).toBe('The season is then early Apr to mid Jul.');
    expect(says('clear', '2027-06-10')).toBe('The season is then early Apr to early Jun.');
    expect(says('clear', '2027-03-01')).toBe(
      'Nothing to pull before the ground is cleared on Mon 1 Mar.',
    );
  });

  it('takes along the later sowings that wait for the same step', () => {
    const plan = (from: string) => ({ plan: { sowDirect: { from, to: from } } });
    const now = '2027-04-20';
    const all = ['2027-04-01', '2027-04-15', '2027-05-01', '2027-05-15'].map((from, i) =>
      aGrown(now, lettuce, {
        id: `${i + 1}`,
        ...plan(from),
        ...(i === 0 && { actual: { sowDirect: from } }),
      }),
    );
    const from = (nth: number, stage: Step['stage'] = 'sowDirect') => {
      const series: Series = { all, nth };
      return movedAlong(series, stage).map((g) => g.row.id);
    };
    expect(from(1)).toEqual(['2', '3', '4']);
    expect(from(2)).toEqual(['2', '3', '4']);
    expect(from(4)).toEqual(['4']);
  });
});

describe('the day that a step was done', () => {
  const actual = { sowIndoors: '2027-02-20', plantOut: '2027-06-02' };
  const planted = aGrown('2027-06-20', leek, { actual });
  const problem = (stage: Step['stage'], date: string) =>
    dateProblem(planted, stage, date, '2027-06-20');

  it('cannot be still to come', () => {
    expect(problem('firstHarvest', '2027-06-21')).toBe('That day is still to come.');
    expect(problem('firstHarvest', '2027-06-20')).toBeUndefined();
  });

  it('keeps to the order of the steps', () => {
    expect(problem('plantOut', '2027-02-19')).toBe(
      'That is before it was sown indoors on Sat 20 Feb.',
    );
    expect(problem('sowIndoors', '2027-06-03')).toBe(
      'That is after it was planted out on Wed 2 Jun.',
    );
    expect(problem('sowIndoors', '2027-03-01')).toBeUndefined();
    const old = aGrown('2027-06-20', rhubarb, { plan: {}, actual: { plantOut: '2019-03-10' } });
    expect(dateProblem(old, 'firstHarvest', '2019-03-01', '2027-06-20')).toBe(
      'That is before it was planted in Mar 2019.',
    );
  });
});

describe('a date beside one that is only about right', () => {
  const actual = { sowIndoors: '2027-03-15' };
  const grown = aGrown('2027-06-20', leek, { actual, about: actual });
  const problem = (date: string) => dateProblem(grown, 'plantOut', date, '2027-06-20');

  it('can be a few days on the wrong side of it, and is told how sure that one is', () => {
    expect(problem('2027-03-11')).toBeUndefined();
    expect(problem('2027-03-05')).toBe('That is before it was sown indoors about mid Mar.');
  });
});

describe('what a bed is waiting for', () => {
  const ahead = (today: string, over: Partial<Planting> = {}) =>
    startsAhead([aGrown(today, leek, over)], today).map(({ step }) => step.stage);

  it('is the next step of a plan, until the crop is in the ground', () => {
    expect(ahead('2027-01-05')).toEqual(['sowIndoors']);
    expect(ahead('2027-05-20', { actual: { sowIndoors: '2027-03-01' } })).not.toContain(
      'sowDirect',
    );
    expect(ahead('2027-07-20', { actual: { plantOut: '2027-06-02' } })).toEqual([]);
  });

  it('has a plan that was passed over for a while, because it may be done late', () => {
    const plan = { sowDirect: { from: '2027-07-01', to: '2027-07-15' } };
    const lapsed = (today: string) => aGrown(today, lettuce, { methodId: 'direct-sow', plan });
    const on = (today: string) => startsAhead([lapsed(today)], today).map((s) => s.step.stage);
    const day = ['2027-08-01', '2027-08-20', '2027-09-10', '2027-10-01'].find(
      (one) => lapsed(one).expectation.lapsed,
    );
    expect(day).toBeDefined();
    expect(on(day ?? '')).toEqual(['sowDirect']);
    expect(on('2028-02-01')).toEqual([]);
  });
});
