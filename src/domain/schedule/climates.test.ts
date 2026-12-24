/** What has to hold for every crop in every climate, on whatever day it is started. */
import { describe, expect, it } from 'vitest';
import { addDays, daysBetween, yearOf } from '../dates';
import type { DateWindow, FrostDates, ISODate, StageKey } from '../types';
import {
  type CropChoice,
  type Expectation,
  editWindow,
  expectationOf,
  frostUnderCover,
  groundPeriod,
  isMovable,
  isPerennial,
  lastStartDate,
  nextPlan,
  type Plan,
  planFrom,
  reflow,
  resetWindow,
  resolveMethod,
  type Scheduled,
  STAGES,
  type StoredPlan,
  startWindow,
  tasksForPlanting,
} from '.';
import { earlier, later } from './anchors';
import { hardenOffDays } from './crop';
import { plantingAgeDays } from './resolve';
import { allCrops, aPlanting, colder, frost, type TestPlanting } from './test-crops';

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

const shift = (w: DateWindow, days: number): DateWindow => ({
  from: addDays(w.from, days),
  to: addDays(w.to, days),
});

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
        if (state === 'done' || !isMovable(stage)) continue;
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
        if (state === 'done' || !isMovable(stage)) continue;
        const edited = { ...planting, ...editWindow(planting, stage, due, ctx) };
        const label = `${stage}, started ${late} days late`;
        expect(expectationOf(edited, ctx).get(stage)?.pinned, label).toBe(true);
        expect(reflow(edited, ctx), label).toEqual(reflow(planting, ctx));
        const reset = { ...edited, ...resetWindow(edited, stage, ctx) };
        expect(reflow(reset, ctx), `${label}, and let go again`).toEqual(reflow(planting, ctx));
      }
    }
  });

  /** A planting in which the user has moved every date there is, some sooner and some later. */
  const allChosen = () => {
    const plan = nextPlan(choice, climate, '2027-01-01');
    const { stage: root } = startOf(plan);
    const by = { plantOut: 3, firstHarvest: -5, lastHarvest: 6, clear: 9 };
    const bare = aPlanting(crop, { methodId: method.id, plan });
    const ctx = { crop, frost: climate, today: '2026-12-01' };
    let planting: Scheduled = bare;
    for (const [stage, days] of Object.entries(by) as [keyof typeof by, number][]) {
      const due = expectationOf(planting, ctx).get(stage)?.due;
      if (!due || stage === root) continue;
      planting = { ...planting, ...editWindow(planting, stage, shift(due, days), ctx) };
    }
    return { planting, bare, ctx, ...startOf(plan) };
  };

  it('has the same dates for a start that is planned as for one that was done', () => {
    const { planting, ctx, stage: root, open } = allChosen();
    const length = daysBetween(open.from, open.to);
    for (const late of [-20, -3, 0, length, length + 12, length + 45]) {
      const date = addDays(open.from, late);
      const done = expectationOf({ ...planting, actual: { [root]: date } }, ctx);
      const edited = editWindow(planting, root, { from: date, to: date }, ctx);
      const planned = expectationOf({ ...planting, ...edited }, ctx);
      const dates = (e: Expectation) => e.stages.slice(1).map((s) => [s.stage, s.due, s.pinned]);
      expect(dates(planned), `started on ${date}`).toEqual(dates(done));
    }
  });

  it('puts back a date that the user chose no further than it takes to be ready', () => {
    const { planting, bare, ctx, stage: root, open } = allChosen();
    const { plan, pinned = [] } = planting;
    const chosen = plan.firstHarvest;
    const lead = pinned.find((p) => p.stage === 'firstHarvest')?.sooner ?? 0;
    if (!chosen) return;
    // On its own, so that nothing else holds the harvest up or cuts it short.
    const own = {
      plan: { ...bare.plan, firstHarvest: chosen },
      pinned: pinned.filter((p) => p.stage === 'firstHarvest'),
    };
    for (const late of [-20, 0, 10, 30, 60]) {
      const started = { ...bare, actual: { [root]: addDays(open.from, late) } };
      const readyFrom = (p: Scheduled) => expectationOf(p, ctx).get('firstHarvest')?.due.from ?? '';
      const soonest = addDays(readyFrom(started), -lead);
      expect(readyFrom({ ...started, ...own }), `${late} days late`).toBe(
        later(chosen.from, soonest),
      );
    }
  });

  it('forgets none of them when the start is put off and moved back, in one go or in steps', () => {
    const { planting, ctx, stage: root, open } = allChosen();
    const startOn = (from: Scheduled, days: number): Scheduled => ({
      ...from,
      ...editWindow(from, root, shift(open, days), ctx),
    });
    for (const by of [-10, 8, 28, 82, 200, 365]) {
      const away = startOn(planting, by);
      expect(reflow(startOn(away, 0), ctx), `${by} days and back`).toEqual(reflow(planting, ctx));
      const steps = [0.25, 0.5, 0.75, 1].map((part) => Math.round(by * part));
      expect(reflow(steps.reduce(startOn, planting), ctx), `${by} days in steps`).toEqual(
        reflow(away, ctx),
      );
    }
  });

  it('gets its full time to harden off, unless the user cuts that short once it has begun', () => {
    const plan = nextPlan(choice, climate, '2027-01-01');
    if (!plan.sowIndoors || !plan.plantOut || !plan.hardenOff) return;
    const { from: sown } = plan.sowIndoors;
    const today = '2026-12-01';
    const ctx = { crop, frost: climate, today };
    const bare = aPlanting(crop, { methodId: method.id, plan });
    for (const by of [0, -3, -7, -14]) {
      const wanted = shift(plan.plantOut, by);
      if (wanted.from <= addDays(sown, hardenOffDays(choice))) continue;
      const planting = { ...bare, ...editWindow(bare, 'plantOut', wanted, ctx) };
      const outOf = (dates: Partial<StoredPlan>, begun: ISODate) => {
        const actual = { sowIndoors: sown, hardenOff: begun };
        return reflow({ ...planting, ...dates, actual }, ctx).plantOut as DateWindow;
      };
      const { hardenOff } = reflow({ ...planting, actual: { sowIndoors: sown } }, ctx);
      const { from, to } = hardenOff as DateWindow;
      for (const begun of [from, addDays(from, 7), to, addDays(to, 10)]) {
        const label = `planting out moved ${by} days, hardening off from ${begun}`;
        const ready = addDays(begun, hardenOffDays(choice));
        expect(outOf({}, begun).from, label).toBe(later(wanted.from, ready));
        const nearer = { from: addDays(begun, 2), to: addDays(begun, 5) };
        const actual = { sowIndoors: sown, hardenOff: begun };
        const cut = editWindow({ ...planting, actual }, 'plantOut', nearer, ctx);
        expect(outOf(cut, begun), label).toEqual(nearer);
        // It was two days, whichever day that was counted from.
        expect(outOf(cut, addDays(begun, 4)).from, label).toBe(addDays(begun, 6));
      }
    }
  });

  it('is called late only by the days that its harvest moves, and not at all while it is on time', () => {
    const { planting: chosen, bare, ctx, stage: root, open } = allChosen();
    const nextYear = editWindow(chosen, root, shift(open, 365), ctx);
    const plans: Scheduled[] = [bare, chosen, { ...chosen, ...nextYear }];
    for (const planting of plans) {
      const start = planting.plan[root] as DateWindow;
      const onDay = (date: ISODate) =>
        ({ ...bare, ...planting, actual: { [root]: date } }) as TestPlanting & Scheduled;
      for (const place of [climate, colder(12)]) {
        const at = (today: ISODate) => ({ crop, frost: place, today });
        const readyOnDay = (date: ISODate) => {
          const e = expectationOf(onDay(date), at(date));
          return (e.get('firstHarvest') ?? e.get('clear'))?.due.from ?? '';
        };
        for (const date of [start.from, start.to]) {
          expect(expectationOf(onDay(date), at(date)).driftDays).toBe(0);
          const picked = {
            ...onDay(date),
            actual: { [root]: date, firstHarvest: readyOnDay(date) },
          };
          expect(expectationOf(picked, at(date)).driftDays).toBe(0);
          const jobs = tasksForPlanting(onDay(date), at(date));
          expect(jobs.flatMap((t) => t.reasons.filter((r) => r.kind === 'drift'))).toEqual([]);
        }
        const late = addDays(start.to, 12);
        const moved = daysBetween(readyOnDay(start.to), readyOnDay(late));
        const { driftDays, stages } = expectationOf(onDay(late), at(late));
        expect(driftDays).toBe(moved);
        // Planting out on the day that it is due makes it no later, and no sooner.
        const out = stages.find((s) => s.stage === 'plantOut' && s.state !== 'done')?.due.from;
        if (!out) continue;
        const planted = { ...onDay(late), actual: { [root]: late, plantOut: out } };
        expect(expectationOf(planted, at(out)).driftDays).toBe(moved);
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
      const fresh = planFrom(choice, open, other);
      expect(editWindow(planting, stage, open, ctx).plan).toEqual(fresh);
      expect(reflow(planting, ctx)).toEqual(fresh);
    }
  });
});

it('covers the crops that differ in how they are timed', () => {
  expect(ways.length).toBeGreaterThan(50);
  expect(new Set(ways.map((w) => yearOf(w.climate.lastSafe)))).toEqual(new Set([2027]));
});
