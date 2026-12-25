import { describe, expect, it } from 'vitest';
import { aDay } from '../schedule/test-crops';
import { aBed, aTree } from '../tasks/test-plot';
import type { ISODate, Task, TaskState } from '../types';
import { emergenceOf, hasNotComeUp } from './emergence';
import { type ForecastRecords, plotForecasts } from './plot';
import { observationPrompts } from './prompts';
import { cropNamed, grown, outlookOn, picked, recordsOf, saw } from './test-season';

function ask(today: ISODate, over: Partial<ForecastRecords>, states: TaskState[] = []): Task[] {
  const forecasts = plotForecasts(recordsOf(over), outlookOn(today));
  return observationPrompts(forecasts, states, today);
}
const titles = (tasks: readonly Task[]) => tasks.map(({ title }) => title);

const skip = (task: Task | undefined, doneAt: ISODate): TaskState => ({
  id: task?.key as string,
  taskKey: task?.key as string,
  state: 'dismissed',
  doneAt,
  createdAt: 0,
  updatedAt: 0,
  deletedAt: null,
  rev: 1,
});

const beans = grown('broad-bean', 'direct-sow', '2027-03-15');
const up = saw('broad-bean', '2027-04-10', { milestone: 'germinated' });

describe('seed in the ground', () => {
  const carrots = grown('carrot', 'direct-sow', '2027-04-10');

  it('is asked about once most of it should be up', () => {
    expect(ask('2027-04-20', { plantings: [carrots] })).toEqual([]);
    expect(ask('2027-04-28', { plantings: [carrots] })).toMatchObject([
      {
        key: 'carrot:observe:germinated',
        kind: 'observe',
        title: 'Any sign of the carrots yet?',
        plantingId: 'carrot',
        bedId: '1',
        action: { observe: 'germinated' },
        reasons: [{ kind: 'no-show', sown: '2027-04-10' }],
      },
    ]);
  });

  it('counts a day in cold soil as half', () => {
    const ctx = (soilTemp6cmC: number) => ({
      crop: cropNamed('carrot'),
      today: '2027-05-01',
      weather: Array.from({ length: 21 }, (_, i) =>
        aDay(`2027-04-${String(10 + i).padStart(2, '0')}`, { soilTemp6cmC }),
      ),
    });
    const warm = emergenceOf(carrots, ctx(12));
    const cold = emergenceOf(carrots, ctx(3));
    expect(warm?.window).toEqual({ from: '2027-04-27', to: '2027-05-04' });
    expect(cold?.window.from).toBe('2027-05-08');
    expect(cold && warm && cold.doubtful > warm.doubtful).toBe(true);
  });

  it('has failed when somebody looked after all that time, and not when nobody did', () => {
    const comesUp = emergenceOf(carrots, { crop: cropNamed('carrot'), today: '2027-05-20' });
    if (!comesUp) throw new Error('It was sown');
    const missed = (date: ISODate) =>
      saw('carrot', date, { milestone: 'germinated', notYet: true });
    expect(hasNotComeUp(comesUp, [])).toBe(false);
    expect(hasNotComeUp(comesUp, [missed('2027-04-30')])).toBe(false);
    expect(hasNotComeUp(comesUp, [missed('2027-05-10')])).toBe(true);
    const flowering = saw('carrot', '2027-05-12', { milestone: 'true-leaves' });
    expect(hasNotComeUp(comesUp, [missed('2027-05-10'), flowering])).toBe(false);
  });

  it('is taken to be up when nobody ever answered, so that the flowers are asked about', () => {
    const asked = (observations: ReturnType<typeof saw>[] = []) =>
      titles(ask('2027-05-18', { plantings: [beans], observations }));
    expect(asked()).toEqual(['Broad beans: first flowers open yet?']);
    const never = saw('broad-bean', '2027-05-09', { milestone: 'germinated', notYet: true });
    expect(asked([never])).toEqual([]);
  });

  it('is not asked about when it was raised in pots or bought', () => {
    const bought = grown('leek', 'plants', '2027-06-20');
    expect(emergenceOf(bought, { crop: cropNamed('leek'), today: '2027-07-10' })).toBeNull();
  });
});

describe('what is on its way', () => {
  it('is asked about when the next thing to see is due, with what it is good for', () => {
    const [task] = ask('2027-05-08', { plantings: [beans], observations: [up] });
    expect(task).toMatchObject({
      key: 'broad-bean:observe:first-flower',
      title: 'Broad beans: first flowers open yet?',
      action: { observe: 'first-flower' },
    });
    expect(task?.reasons).toMatchObject([
      { text: 'The first harvest is usually 5 to 7 weeks after it' },
      { text: expect.stringMatching(/^Saying so narrows the forecast to about /) },
    ]);
  });

  it('is asked to be judged when it could be ready, by the signs that the crop goes by', () => {
    const garlic = grown('garlic', 'autumn-sets', '2026-10-20');
    const back = saw('garlic', '2027-06-01', { milestone: 'dying-back' });
    const [task] = ask('2027-06-20', { plantings: [garlic], observations: [back] });
    expect(task).toMatchObject({
      key: 'garlic:ready:first',
      title: 'Garlic: ready to lift yet?',
      reasons: [{ kind: 'text', text: cropNamed('garlic').harvest.readyWhen }],
      action: { readiness: true },
    });
  });

  it('is asked whether it is over when nothing has been picked for ten days', () => {
    const courgettes = grown('courgette', 'indoor-sow', '2027-05-01', {
      actual: { sowIndoors: '2027-05-01', plantOut: '2027-06-05', firstHarvest: '2027-07-15' },
    });
    const harvests = [picked('courgette', '2027-07-15'), picked('courgette', '2027-08-20')];
    expect(ask('2027-08-29', { plantings: [courgettes], harvests })).toEqual([]);
    expect(ask('2027-08-30', { plantings: [courgettes], harvests })).toMatchObject([
      { title: 'Courgettes: finished cropping?', action: { stage: 'lastHarvest' } },
    ]);
    const final = [...harvests, picked('courgette', '2027-08-25', { final: true })];
    expect(ask('2027-09-10', { plantings: [courgettes], harvests: final })).toEqual([]);
    // Whoever writes down no harvests may be picking all the time.
    expect(ask('2027-08-30', { plantings: [courgettes] })).toEqual([]);
  });

  it('can be put off, and comes back when it has rested', () => {
    const carrots = grown('carrot', 'direct-sow', '2027-04-10');
    const [task] = ask('2027-04-28', { plantings: [carrots] });
    const resting = { ...skip(task, '2027-04-28'), state: 'snoozed', until: '2027-05-08' } as const;
    const on = (day: string) => titles(ask(day, { plantings: [carrots] }, [resting]));
    expect(on('2027-04-28')).toEqual([]);
    expect(on('2027-05-07')).toEqual([]);
    expect(on('2027-05-08')).toEqual(['Any sign of the carrots yet?']);
  });

  it('is not asked whether it has settled in while it is still in pots', () => {
    const leeks = grown('leek', 'indoor-sow', '2027-05-01');
    for (const day of ['2027-07-03', '2027-07-15', '2027-07-30']) {
      expect(ask(day, { plantings: [leeks] }).map(({ key }) => key)).not.toContain(
        'leek:observe:established',
      );
    }
  });

  it('is left alone when it stands until it is wanted', () => {
    const leeks = grown('leek', 'indoor-sow', '2027-04-10', {
      actual: { sowIndoors: '2027-04-10', plantOut: '2027-06-20' },
    });
    expect(ask('2027-11-15', { plantings: [leeks] })).toEqual([]);
  });

  it('asks a tree about its blossom each year, and not about what is only for a diary', () => {
    const [task] = ask('2027-05-12', { trees: [aTree('tree')] });
    expect(task).toMatchObject({
      key: 'tree:observe:full-flower:2027',
      treeId: 'tree',
      action: { observe: 'full-flower' },
    });
    for (const today of ['2027-03-25', '2027-06-20']) {
      const keys = ask(today, { trees: [aTree('tree')] }).map(({ key }) => key);
      expect(keys.filter((key) => /bud-burst|fruit-set|june-drop/.test(key))).toEqual([]);
    }
  });
});

describe('how often', () => {
  const plantings = ['1', '2', '3', '4'].map((n) =>
    grown('carrot', 'direct-sow', '2027-04-10', { id: `carrots-${n}`, bedId: n }),
  );
  const beds = ['1', '2', '3', '4'].map((id) => aBed(id));
  const today = '2027-04-28';

  it('is twice a day at most, over the whole plot', () => {
    const first = ask(today, { plantings, beds });
    expect(titles(first)).toHaveLength(2);
    // One is answered and one is skipped, and nothing takes their place that day.
    const answer = saw('carrots-1', today, { milestone: 'germinated' });
    const told = { plantings, beds, observations: [answer] };
    expect(ask(today, told)).toHaveLength(1);
    expect(ask(today, told, [skip(first[1], today)])).toEqual([]);
    expect(ask('2027-04-29', told, [skip(first[1], today)])).toHaveLength(2);
  });

  it('is once a week about each planting, answered or skipped', () => {
    const notYet = saw('broad-bean', '2027-05-20', { milestone: 'first-flower', notYet: true });
    const answered = { plantings: [beans], observations: [up, notYet] };
    expect(ask('2027-05-26', answered)).toEqual([]);
    // The flowers are overdue from here on, so it is worth another look.
    expect(ask('2027-05-28', answered)).toMatchObject([{ action: { observe: 'first-flower' } }]);

    const [task] = ask('2027-05-08', { plantings: [beans], observations: [up] });
    const skipped = [skip(task, '2027-05-08')];
    expect(ask('2027-05-14', { plantings: [beans], observations: [up] }, skipped)).toEqual([]);
    for (const day of ['2027-05-15', '2027-05-20', '2027-05-28']) {
      const keys = ask(day, { plantings: [beans], observations: [up] }, skipped).map((t) => t.key);
      expect(keys).not.toContain(task?.key);
    }
  });

  it('does not go on for ever about what nobody answers', () => {
    expect(ask('2027-06-20', { plantings: plantings.slice(0, 1), beds })).toEqual([]);
  });
});
