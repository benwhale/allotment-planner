/** What has to hold for every crop in every climate, on whatever day it is started. */
import { describe, expect, it } from 'vitest';
import { addDays, daysBetween, yearOf } from '../dates';
import type { DateWindow, FrostDates, ISODate, StageKey } from '../types';
import {
  type CropChoice,
  editWindow,
  expectationOf,
  frostUnderCover,
  groundPeriod,
  isPerennial,
  lastStartDate,
  nextPlan,
  type Plan,
  planFrom,
  reflow,
  resetWindow,
  resolveMethod,
  STAGES,
  type StoredPlan,
  startWindow,
} from '.';
import { earlier } from './anchors';
import { plantingAgeDays } from './resolve';
import { allCrops, aPlanting, colder, frost } from './test-crops';

const climates: Record<string, FrostDates> = {
  ordinary: frost,
  'cold valley': colder(28),
  'mild coast': colder(-60),
  polytunnel: frostUnderCover(frost, 'polytunnel'),
};

const ways: { name: string; choice: CropChoice; climate: FrostDates }[] = Object.entries(
  climates,
).flatMap(([place, climate]) =>
  allCrops.flatMap((crop) =>
    crop.methods.map((method) => ({
      name: `${crop.id} ${method.id}, ${place}`,
      choice: { crop, method },
      climate,
    })),
  ),
);

const days = (from: ISODate, count: number, step: number) =>
  Array.from({ length: Math.ceil(count / step) }, (_, i) => addDays(from, i * step));

const startOf = (plan: Plan) => {
  const stage = (['sowIndoors', 'sowDirect', 'plantOut'] as const).find((s) => plan[s]);
  if (!stage) throw new Error('It has no start');
  return { stage, open: plan[stage] as DateWindow };
};
const readyOn = (plan: Plan): ISODate => (plan.firstHarvest ?? plan.clear)?.from ?? '';

/** Everything wrong with a plan: windows inside out, stages out of order, or a year lost. */
function faults(plan: Plan, isForYears: boolean): string[] {
  const found: string[] = [];
  let before: ISODate | undefined;
  for (const stage of STAGES) {
    const open = plan[stage];
    if (!open) continue;
    if (!(open.from <= open.to)) found.push(`${stage} closes before it opens`);
    if (before && open.from < before && stage !== 'hardenOff') found.push(`${stage} too early`);
    before = open.from;
  }
  const { open } = startOf(plan);
  const ground = plan.plantOut ?? open;
  if (daysBetween(open.from, ground.from) > 180) found.push('a year in pots');
  const wait = daysBetween(ground.from, readyOn(plan));
  if (wait < 14) found.push('ready at once');
  if (wait > 400 && !isForYears) found.push('a year too long in the ground');
  return found;
}

describe.each(ways)('$name', ({ choice, climate }) => {
  const { crop, method } = choice;
  const isForYears = isPerennial(crop);

  it('has a calendar in order', () => {
    for (const year of [2026, 2027, 2028]) {
      expect(faults(resolveMethod(choice, climate, year), isForYears)).toEqual([]);
    }
  });

  it('plans from any day of the year, never sooner for having started later', () => {
    let last: ISODate = '2000-01-01';
    for (const from of days('2027-01-01', 366, 5)) {
      const plan = nextPlan(choice, climate, from);
      expect(faults(plan, isForYears), `from ${from}`).toEqual([]);
      expect(startOf(plan).open.from >= from).toBe(true);
      const ready = readyOn(plan);
      expect(ready >= last, `${ready} from ${from} on, but ${last} before that`).toBe(true);
      last = ready;
    }
  });

  it('keeps its harvest year on every day of its season, and a little after', () => {
    const { from } = startWindow(choice, climate, 2027);
    const until = addDays(lastStartDate(choice, climate, 2027), 14);
    const plan = resolveMethod(choice, climate, 2027);
    const { stage } = startOf(plan);
    for (const date of days(from, daysBetween(from, until), 3)) {
      const planting = aPlanting(crop, {
        methodId: method.id,
        plan: nextPlan(choice, climate, earlier(date, lastStartDate(choice, climate, 2027))),
        actual: { [stage]: date },
      });
      const e = expectationOf(planting, { crop, frost: climate, today: date });
      const { sowIndoors, plantOut } = reflow(planting, { crop, frost: climate, today: date });
      if (sowIndoors && plantOut) {
        const age = daysBetween(sowIndoors.from, plantOut.from);
        expect(age, `days old at planting, sown on ${date}`).toBeGreaterThanOrEqual(
          plantingAgeDays(method),
        );
      }
      const moved = daysBetween(
        readyOn(planting.plan),
        readyOn(reflow(planting, { crop, frost: climate, today: date })),
      );
      expect(Math.abs(moved), `${stage} on ${date}`).toBeLessThan(60);
      expect(e.driftDays).toBeLessThan(60);
      const ground = groundPeriod(planting, { crop, frost: climate, today: date });
      expect(ground?.until === null).toBe(isForYears);
      expect((ground?.soonest ?? '') <= (ground?.until ?? '')).toBe(true);
    }
  });

  it('goes to its bed no sooner than planned when it is sown early', () => {
    for (const from of days('2027-01-01', 366, 40)) {
      const plan = nextPlan(choice, climate, from);
      const { stage, open } = startOf(plan);
      if (stage === 'plantOut') return;
      for (const early of [2, 10, 30]) {
        const sown = addDays(open.from, -early);
        const planting = aPlanting(crop, { methodId: method.id, plan, actual: { [stage]: sown } });
        const { plantOut } = reflow(planting, { crop, frost: climate, today: sown });
        expect(plantOut, `sown ${early} days early, planned from ${from}`).toEqual(plan.plantOut);
      }
    }
  });

  it('comes out as asked when a stage still to come is moved', () => {
    const plan = nextPlan(choice, climate, '2027-01-01');
    const { stage: root, open } = startOf(plan);
    const logs: Partial<Record<StageKey, ISODate>>[] = [
      {},
      { [root]: addDays(open.from, -10) },
      { [root]: open.from },
      { [root]: addDays(open.to, 5) },
      { [root]: addDays(open.to, 14) },
    ];
    for (const actual of logs) {
      const planting = aPlanting(crop, { methodId: method.id, plan, actual });
      const ctx = { crop, frost: climate, today: actual[root] ?? '2027-01-01' };
      const e = expectationOf(planting, ctx);
      const picked = e.get('firstHarvest')?.expected.from ?? '';
      for (const { stage, state, due } of e.stages) {
        if (state === 'done') continue;
        for (const by of [-10, -4, -1, 3, 21]) {
          const wanted = { from: addDays(due.from, by), to: addDays(due.to, by) };
          // Nobody can have the past, or a last harvest before the first.
          if (wanted.from <= ctx.today) continue;
          if (stage === 'lastHarvest' && wanted.from < picked) continue;
          const moved = { ...planting, ...editWindow(planting, stage, wanted, ctx) };
          const now = expectationOf(moved, ctx).get(stage)?.due;
          expect(now, `${stage} moved by ${by} days after ${JSON.stringify(actual)}`).toEqual(
            wanted,
          );
        }
      }
    }
  });

  it('comes out as asked when one stage is moved after another', () => {
    const plan = nextPlan(choice, climate, '2027-01-01');
    const { stage: root, open } = startOf(plan);
    const shift = (w: DateWindow, days: number) => ({
      from: addDays(w.from, days),
      to: addDays(w.to, days),
    });
    for (const early of [-10, 0, 10]) {
      const sown = addDays(early > 0 ? open.to : open.from, early);
      const planting = aPlanting(crop, { methodId: method.id, plan, actual: { [root]: sown } });
      const ctx = { crop, frost: climate, today: sown };
      const dueNow = (dates: Partial<StoredPlan>, stage: StageKey) =>
        expectationOf({ ...planting, ...dates }, ctx).get(stage)?.due as DateWindow;
      for (const [chosen, then] of [
        ['clear', 'firstHarvest'],
        ['clear', 'lastHarvest'],
        ['lastHarvest', 'firstHarvest'],
        ['clear', 'plantOut'],
      ] as const) {
        if (!plan[chosen] || !plan[then] || then === root) continue;
        for (const by of [-7, 12]) {
          const own = shift(dueNow({}, chosen), by);
          if (own.from <= dueNow({}, 'firstHarvest').from) continue;
          const first = editWindow(planting, chosen, own, ctx);
          for (const next of [-3, 4]) {
            const wanted = shift(dueNow(first, then), next);
            if (wanted.from <= sown || wanted.from >= own.from) continue;
            if (then === 'lastHarvest' && wanted.from < dueNow(first, 'firstHarvest').from)
              continue;
            const second = editWindow({ ...planting, ...first }, then, wanted, ctx);
            const label = `${chosen} ${by}, then ${then} ${next}, sown ${early}`;
            expect(dueNow(second, then), label).toEqual(wanted);
            // What was chosen first stays, unless the harvest was moved past it.
            const isPast = then !== 'plantOut' && wanted.to > own.to;
            if (!isPast) expect(dueNow(second, chosen), label).toEqual(own);
          }
        }
      }
    }
  });

  it('changes no date when a stage is asked for on the day it is due anyway', () => {
    const plan = nextPlan(choice, climate, '2027-01-01');
    const { stage: root, open } = startOf(plan);
    for (const late of [null, -10, 0, 30]) {
      const sown = late === null ? undefined : addDays(open.from, late);
      const actual = sown ? { [root]: sown } : {};
      const planting = aPlanting(crop, { methodId: method.id, plan, actual });
      const ctx = { crop, frost: climate, today: sown ?? '2027-01-01' };
      for (const { stage, state, due } of expectationOf(planting, ctx).stages) {
        if (state === 'done') continue;
        const edited = { ...planting, ...editWindow(planting, stage, due, ctx) };
        const label = `${stage}, started ${late} days late`;
        expect(expectationOf(edited, ctx).get(stage)?.pinned, label).toBe(true);
        expect(reflow(edited, ctx), label).toEqual(reflow(planting, ctx));
        const reset = { ...edited, ...resetWindow(edited, stage, ctx) };
        expect(reflow(reset, ctx), `${label}, and let go again`).toEqual(reflow(planting, ctx));
      }
    }
  });

  it('moves the dates that the user chose as much for a start that is planned as for one done', () => {
    const plan = nextPlan(choice, climate, '2027-01-01');
    const { stage: root, open } = startOf(plan);
    const own = {
      prickOut: 2,
      hardenOff: -4,
      plantOut: 1,
      firstHarvest: 5,
      lastHarvest: 6,
      clear: 9,
    };
    const pinned = STAGES.filter((s) => s in own && plan[s] && s !== root);
    const chosen = pinned.map((s) => {
      const { from, to } = plan[s] as DateWindow;
      const by = own[s as keyof typeof own];
      return [s, { from: addDays(from, by), to: addDays(to, by) }];
    });
    const planting = {
      ...aPlanting(crop, { methodId: method.id, plan: { ...plan, ...Object.fromEntries(chosen) } }),
      pinned: Object.fromEntries(pinned.map((s) => [s, 0])),
    };
    const length = daysBetween(open.from, open.to);
    for (const late of [-20, -3, 0, length, length + 1, length + 12, length + 45]) {
      const date = addDays(open.from, late);
      const ctx = { crop, frost: climate, today: earlier(date, '2027-01-01') };
      const done = expectationOf({ ...planting, actual: { [root]: date } }, ctx);
      const edited = editWindow(planting, root, { from: date, to: date }, ctx);
      const planned = expectationOf({ ...planting, ...edited }, ctx);
      for (const stage of pinned) {
        const [a, b] = [planned.get(stage), done.get(stage)];
        const label = `${stage}, started ${late} days after ${open.from}`;
        expect([a?.pinned, a?.due], label).toEqual([b?.pinned, b?.due]);
        const isWaiting = stage === 'plantOut'; // until they are old enough
        if (late <= length && !isWaiting) expect(a?.due, label).toEqual(planting.plan[stage]);
      }
    }
  });

  it('goes by new frost dates for all that the user did not choose', () => {
    const planting = aPlanting(crop, {
      methodId: method.id,
      plan: nextPlan(choice, climate, '2027-01-01'),
    });
    const { stage, open } = startOf(planting.plan);
    for (const other of Object.values(climates)) {
      const ctx = { crop, frost: other, today: '2027-01-01' };
      expect(editWindow(planting, stage, open, ctx).plan).toEqual(planFrom(choice, open, other));
    }
  });
});

it('covers the crops that differ in how they are timed', () => {
  expect(ways.length).toBeGreaterThan(50);
  expect(new Set(ways.map((w) => yearOf(w.climate.lastSafe)))).toEqual(new Set([2027]));
});
