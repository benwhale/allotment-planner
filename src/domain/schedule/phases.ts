/** What a planting is doing over a stretch of time, for a bar along the year. */
import { yearOf } from '../dates';
import type { DateWindow, ISODate } from '../types';
import { earlier, later, yearlyWindow } from './anchors';
import { isPerennial, perennialSeasons } from './crop';
import { expectationOf, groundPeriod, type ScheduleContext, type Scheduled } from './reflow';

/** Null = since before anyone kept a record, or for as long as nobody clears it. */
export interface Stay {
  from: ISODate | null;
  to: ISODate | null;
}

export interface Phases {
  /** In pots or in a seedbed, until it is planted out. */
  raised: DateWindow | null;
  /** In its bed. Null when it never got there, or never will. */
  inBed: Stay | null;
  /**
   * When there is something to pick, within that: one day for what is lifted at once. A perennial has
   * its seasons every year, and chard that stood the winter is cut again in spring.
   */
  picked: DateWindow[];
}

const NEVER: Phases = { raised: null, inBed: null, picked: [] };

/**
 * The phases of a planting: what happened, and then what is expected now. `during` says which years
 * of a perennial to give. The other dates are given in full, also outside it.
 */
export function phasesOf(planting: Scheduled, ctx: ScheduleContext, during: DateWindow): Phases {
  const e = expectationOf(planting, ctx);
  const ground = groundPeriod(planting, ctx);
  const out = e.get('plantOut');
  const sown = out && (e.get('sowIndoors') ?? e.get('sowDirect'));
  if (e.lapsed) return NEVER;
  // Nobody notes the day that something failed, so only what it got to is known.
  const isRaised = sown && (!planting.failed || out.state === 'done');
  const raised = isRaised ? { from: sown.expected.from, to: out.expected.from } : null;
  if (!ground) return { ...NEVER, raised };

  // What was left standing is cut once more in spring, and is there until then.
  const isOver = e.get('lastHarvest')?.expected.to ?? '9999';
  const spring = planting.actual.firstHarvest && isOver < ctx.today ? e.again : null;
  const inBed = { from: ground.from, to: spring ? spring.to : ground.until };
  const first = e.get('firstHarvest')?.expected.from;
  const within = ({ from, to }: DateWindow): DateWindow[] => {
    const start = later(from, later(inBed.from ?? from, first ?? from));
    const end = inBed.to ? earlier(to, inBed.to) : to;
    // One day is a harvest only if somebody logged it: it may just be the day of the clearing.
    const isLogged = from === to && planting.actual.firstHarvest !== undefined;
    return start < end || (start === end && isLogged) ? [{ from: start, to: end }] : [];
  };
  if (planting.failed && !planting.actual.firstHarvest) return { raised, inBed, picked: [] };
  if (isPerennial(ctx.crop)) {
    const picked = perennialSeasons(ctx.crop, ctx.variety).flatMap((season) => {
      // A season can run over new year.
      const [from, to] = [yearOf(during.from) - 1, yearOf(during.to)];
      const years = Array.from({ length: to - from + 1 }, (_, i) => from + i);
      return years.flatMap((year) => within(yearlyWindow(season, year)));
    });
    const isDuring = (w: DateWindow) => w.to >= during.from && w.from <= during.to;
    return {
      raised,
      inBed,
      picked: picked.filter(isDuring).sort((a, b) => a.from.localeCompare(b.from)),
    };
  }
  const last = e.get('lastHarvest')?.expected.to ?? inBed.to;
  const picked = first && last ? within({ from: first, to: last }) : [];
  return { raised, inBed, picked: spring ? [...picked, ...within(spring)] : picked };
}
