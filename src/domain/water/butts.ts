/**
 * How full each water butt is (docs/03-architecture.md §5.9, research 03 §5): the level the user last
 * saw, with what its roof has shed since, less what was drawn from it for watering.
 */
import { addDays } from '../dates';
import { areaM2 } from '../geometry';
import type { ISODate, Structure, WateringEvent } from '../types';
import { LIKELY_PCT, type Timeline } from './timeline';

/** Share of the rain on a roof that reaches the butt, past the splashes, the gutter and the diverter. */
const CATCH = 0.8;
/** The first rain of a day only wets the roof. */
export const FIRST_FLUSH_MM = 0.5;
/** Less than a can: the tap runs dry above the last of it. */
const EMPTY_L = 10;
/** Watering is averaged over this long to say when a butt will run out. */
const USE_DAYS = 14;
const NOTABLE_RAIN_MM = 2;

export type Butt = Structure & { butt: NonNullable<Structure['butt']> };

export interface ButtDay {
  date: ISODate;
  when: 'past' | 'today' | 'forecast';
  /** At the end of the day. For today, now. */
  levelL: number;
  caughtL: number;
  drawnL: number;
}

export interface ButtLevel {
  structureId: string;
  /** Now, without the rain that is still to come today. */
  levelL: number;
  capacityL: number;
  /** The roof that feeds it, or 0 when it is filled by hand. Butts on one roof share it. */
  roofM2: number;
  /** Litres a day drawn over the last fortnight. */
  useLPerDay: number;
  /** At that rate, with the rain that is likely. Null when it lasts beyond the forecast. */
  daysUntilEmpty: number | null;
  /** The next rain that is likely and worth having, and what it should add. */
  nextRain: { date: ISODate; mm: number; probPct: number; addsL: number } | null;
  /** From the day the level was last seen, or the first with weather, through the forecast. */
  series: ButtDay[];
}

export const isButt = (s: Structure): s is Butt => s.kind === 'waterbutt' && s.butt !== undefined;

/** The roof over a structure, seen from above, which is what the rain falls on. */
export const roofM2Of = (s: Structure): number => areaM2(s.shape);

/** Litres that a day's rain brings off a roof. */
export const roofYieldL = (roofM2: number, rainMm: number): number =>
  roofM2 * Math.max(0, rainMm - FIRST_FLUSH_MM) * CATCH;

/** The structure whose roof a butt collects from, if it is still there. */
export const roofOf = (butt: Butt, structures: readonly Structure[]): Structure | undefined =>
  structures.find((s) => s.id === butt.butt.roofStructureId);

/** By structure id. The timeline is the one the beds use. */
export function buttLevels(input: {
  structures: Structure[];
  waterings: WateringEvent[];
  timeline: Timeline;
}): Map<string, ButtLevel> {
  const { structures, waterings, timeline } = input;
  // Butts share the roof they stand by, unless one has a part of it to itself.
  const together = new Map<string, { roofM2: number; butts: Butt[] }>();
  for (const butt of structures.filter(isButt)) {
    const { roofAreaM2 } = butt.butt;
    const roof = roofAreaM2 === undefined ? roofOf(butt, structures) : undefined;
    const key = roof?.id ?? butt.id;
    const roofM2 = roof ? roofM2Of(roof) : (roofAreaM2 ?? 0);
    together.set(key, { roofM2, butts: [...(together.get(key)?.butts ?? []), butt] });
  }
  const levels = [...together.values()].flatMap(({ roofM2, butts }) =>
    levelsOnRoof(roofM2, butts, waterings, timeline),
  );
  return new Map(levels.map((level) => [level.structureId, level]));
}

interface Run {
  butt: Butt;
  levelL: number;
  drawnOn: ReadonlyMap<ISODate, number>;
  useLPerDay: number;
  series: ButtDay[];
}

function startOf(butt: Butt, waterings: WateringEvent[], { days, today }: Timeline): Run {
  const drawnOn = new Map<ISODate, number>();
  for (const { sourceButtId, date, litres } of waterings) {
    if (sourceButtId === butt.id && date <= today) {
      drawnOn.set(date, (drawnOn.get(date) ?? 0) + litres);
    }
  }
  const drawn = (from: ISODate, before: ISODate) =>
    sum([...drawnOn].flatMap(([date, litres]) => (date >= from && date < before ? litres : [])));
  const { levelL, levelAt } = butt.butt;
  return {
    butt,
    // What fell before the first day with weather is not known, but what was drawn is written down.
    levelL: Math.max(0, levelL - drawn(levelAt, days[0]?.date ?? today)),
    drawnOn,
    useLPerDay: drawn(addDays(today, 1 - USE_DAYS), addDays(today, 1)) / USE_DAYS,
    series: [],
  };
}

/** Butts on one roof fill evenly, and one that is full passes its share on. */
function levelsOnRoof(
  roofM2: number,
  butts: Butt[],
  waterings: WateringEvent[],
  timeline: Timeline,
): ButtLevel[] {
  const { days, todayIndex } = timeline;
  const runs = butts.map((butt) => startOf(butt, waterings, timeline));

  /** Returns what each caught. */
  const fill = (litres: number, filling: Run[]): Map<Run, number> => {
    const caught = new Map<Run, number>();
    let left = litres;
    let open = filling;
    while (left > 0.01 && open.length > 0) {
      const each = left / open.length;
      for (const run of open) {
        const taken = Math.min(each, room(run));
        run.levelL += taken;
        left -= taken;
        caught.set(run, (caught.get(run) ?? 0) + taken);
      }
      open = open.filter((run) => room(run) > 0.01);
    }
    return caught;
  };

  for (const [index, day] of days.entries()) {
    const when = index < todayIndex ? 'past' : index === todayIndex ? 'today' : 'forecast';
    // The level that the user saw holds the rain of that day already.
    const known = runs.filter(({ butt }) => day.date > butt.butt.levelAt);
    const soFarL = roofYieldL(roofM2, when === 'forecast' ? day.rainMm : day.fallenMm);
    const caught = fill(soFarL, known);
    for (const run of runs) {
      if (when === 'past' && day.date < run.butt.butt.levelAt) continue;
      const wanted = when === 'forecast' ? run.useLPerDay : (run.drawnOn.get(day.date) ?? 0);
      const drawnL = Math.min(wanted, run.levelL);
      run.levelL = Math.min(run.butt.butt.capacityL, run.levelL - drawnL);
      const { levelL } = run;
      run.series.push({ date: day.date, when, levelL, caughtL: caught.get(run) ?? 0, drawnL });
    }
    if (when === 'today') fill(roofYieldL(roofM2, day.rainMm) - soFarL, known);
  }

  return runs.map(({ butt, useLPerDay, series }) => {
    const ahead = series.filter((d) => d.when !== 'past');
    const empty = useLPerDay > 0 ? ahead.findIndex((d) => d.levelL < EMPTY_L) : -1;
    return {
      structureId: butt.id,
      levelL: ahead[0]?.levelL ?? 0,
      capacityL: butt.butt.capacityL,
      roofM2,
      useLPerDay,
      daysUntilEmpty: empty < 0 ? null : empty,
      nextRain: nextRain(timeline, ahead, butt.butt.capacityL, roofM2 / runs.length),
      series,
    };
  });
}

const room = ({ butt, levelL }: Run) => Math.max(0, butt.butt.capacityL - levelL);
const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

function nextRain(
  { days }: Timeline,
  ahead: ButtDay[],
  capacityL: number,
  roofM2: number,
): ButtLevel['nextRain'] {
  if (roofM2 === 0) return null;
  for (const { date, forecast } of days) {
    if (!forecast || forecast.rainMm < NOTABLE_RAIN_MM || forecast.probPct < LIKELY_PCT) continue;
    const eve = ahead.findLast((d) => d.date < date) ?? ahead[0];
    const addsL = Math.min(roofYieldL(roofM2, forecast.rainMm), capacityL - (eve?.levelL ?? 0));
    return { date, mm: forecast.rainMm, probPct: forecast.probPct, addsL: Math.max(0, addsL) };
  }
  return null;
}

/**
 * The fields to store when the user says how full a butt looks. What was drawn from it that day is
 * added, because the estimate takes it off again.
 */
export function levelSeen(
  butt: Butt,
  seenL: number,
  date: ISODate,
  waterings: WateringEvent[],
): Pick<Butt['butt'], 'levelL' | 'levelAt'> {
  const drawn = waterings.filter((w) => w.sourceButtId === butt.id && w.date === date);
  return {
    levelL: Math.min(seenL, butt.butt.capacityL) + sum(drawn.map((w) => w.litres)),
    levelAt: date,
  };
}
