import { describe, expect, it } from 'vitest';
import { editWindow, logStage } from '@/domain/schedule';
import { leek, lettuce, rhubarb, runnerBean } from '@/domain/schedule/test-crops';
import type { Grown, Series } from './grown';
import {
  canMove,
  dateProblem,
  effectWords,
  movedAlong,
  planProblem,
  type Step,
  shifted,
  stepDue,
  stepsOf,
} from './steps';
import { aGrown } from './test-grown';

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
      'Clear the bed',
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
      state: 'skipped',
      when: 'Not noted',
    });
  });

  it('leaves the end of the harvest out for a crop that is picked every year', () => {
    const grown = aGrown('2027-06-10', rhubarb, { plan: {}, actual: { plantOut: '2024-03-10' } });
    expect(stepsOf(grown, '2027-06-10').map((s) => s.stage)).not.toContain('lastHarvest');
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
    const step = stepOf(aGrown(late), late, 'sowIndoors');
    expect(step.window.from < late).toBe(true);
    expect(planProblem(step, step.window.from, late)).toBeUndefined();
    expect(planProblem(step, '2027-03-19', late)).toContain('gone by');
    expect(planProblem(step, late, late)).toBeUndefined();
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

  it('has nothing to say about a harvest that has begun, or that comes every year', () => {
    const actual = { sowDirect: '2027-04-10', firstHarvest: '2027-06-20' };
    const picking = aGrown('2027-07-20', lettuce, { actual });
    const cleared = logStage(picking.planting, 'clear', '2027-07-19', lettuce);
    expect(effectWords(picking, cleared, '2027-07-20')).toBeUndefined();
    expect(effectWords(aGrown(today, rhubarb, { plan: {} }), {}, today)).toBeUndefined();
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
  });
});
