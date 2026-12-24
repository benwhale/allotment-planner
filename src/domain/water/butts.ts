/**
 * How full each water butt is (docs/03-architecture.md §5.9, research 03 §5): the level the user last
 * saw, with what its roof has shed since, less what was drawn from it for watering.
 */
import { addDays, dateInZone } from '../dates';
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
  /** Today only: what the rain that is still likely should bring. Tomorrow's level counts it. */
  laterL?: number;
}

export interface ButtLevel {
  structureId: string;
  /** Now, without the rain that is still to come today. */
  levelL: number;
  capacityL: number;
  /**
   * The roof that feeds it, or 0 when it is filled by hand. The butts that share a roof all have
   * the same figure, which leaves out what others have to themselves.
   */
  roofM2: number;
  /** Litres a day drawn over the last fortnight. */
  useLPerDay: number;
  /** At that rate, with the rain that is likely. 0 when it is empty now, null beyond the forecast. */
  daysUntilEmpty: number | null;
  /** The next rain that is likely and worth having, and what the series has it add. */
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
  const butts = structures.filter(isButt);
  const onRoof = (roofM2: number, sharing: Butt[]) =>
    levelsOnRoof(roofM2, sharing, waterings, timeline);

  // Butts share the roof they stand by, but for the parts of it that some have to themselves.
  const shared = structures.flatMap((roof) => {
    const own = butts.filter(({ butt }) => butt.roofStructureId === roof.id);
    const parts = sum(own.map(({ butt }) => butt.roofAreaM2 ?? 0));
    const sharing = own.filter(({ butt }) => butt.roofAreaM2 === undefined);
    return onRoof(Math.max(0, roofM2Of(roof) - parts), sharing);
  });
  const alone = butts
    .filter((b) => b.butt.roofAreaM2 !== undefined || !roofOf(b, structures))
    .flatMap((b) => onRoof(b.butt.roofAreaM2 ?? 0, [b]));
  return new Map([...shared, ...alone].map((level) => [level.structureId, level]));
}

interface Run {
  butt: Butt;
  addedOn: ISODate;
  levelL: number;
  drawnOn: ReadonlyMap<ISODate, number>;
  useLPerDay: number;
  series: ButtDay[];
}

function startOf(butt: Butt, waterings: WateringEvent[], timeline: Timeline): Run {
  const { days, today, timeZone } = timeline;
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
    addedOn: dateInZone(butt.createdAt, timeZone),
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

  /** Shares out what the roof sheds on a day, and returns what went into each butt. */
  const fill = (litres: number, date: ISODate): Map<Run, number> => {
    // The level that the user saw holds the rain of that day already.
    let open = runs.filter(({ butt }) => date > butt.butt.levelAt);
    // How full a butt was before that is not known, but it has taken its share since it came.
    const others = runs.filter((run) => date > run.addedOn && !open.includes(run)).length;
    let left = litres;
    const caught = new Map<Run, number>();
    while (left > 0.01 && open.length > 0) {
      const each = left / (open.length + others);
      left -= each * others;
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
    const soFarL = roofYieldL(roofM2, when === 'forecast' ? day.rainMm : day.fallenMm);
    const caught = fill(soFarL, day.date);
    for (const run of runs) {
      if (when === 'past' && day.date < run.butt.butt.levelAt) continue;
      const wanted = when === 'forecast' ? run.useLPerDay : (run.drawnOn.get(day.date) ?? 0);
      const drawnL = Math.min(wanted, run.levelL);
      run.levelL = Math.min(run.butt.butt.capacityL, run.levelL - drawnL);
      const { levelL } = run;
      run.series.push({ date: day.date, when, levelL, caughtL: caught.get(run) ?? 0, drawnL });
    }
    if (when === 'today') {
      const laterL = roofYieldL(roofM2, day.rainMm) - soFarL;
      for (const [run, litres] of fill(laterL, day.date)) {
        const now = run.series.at(-1);
        if (now) now.laterL = litres;
      }
    }
  }

  return runs.map((run) => {
    const { butt, useLPerDay, series } = run;
    const ahead = series.filter((d) => d.when !== 'past');
    const empty = ahead.findIndex((d) => d.levelL < EMPTY_L);
    return {
      structureId: butt.id,
      levelL: ahead[0]?.levelL ?? 0,
      capacityL: butt.butt.capacityL,
      roofM2,
      useLPerDay,
      daysUntilEmpty: empty < 0 ? null : empty,
      nextRain: roofM2 > 0 ? nextRain(run, timeline) : null,
      series,
    };
  });
}

const room = ({ butt, levelL }: Run) => Math.max(0, butt.butt.capacityL - levelL);
const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

function nextRain({ butt, series }: Run, { days }: Timeline): ButtLevel['nextRain'] {
  for (const { date, forecast } of days) {
    if (!forecast || forecast.rainMm < NOTABLE_RAIN_MM || forecast.probPct < LIKELY_PCT) continue;
    if (date <= butt.butt.levelAt) continue; // the level that was seen stands for that whole day
    const day = series.find((d) => d.date === date);
    const addsL = (day?.when === 'today' ? day.laterL : day?.caughtL) ?? 0;
    return { date, mm: forecast.rainMm, probPct: forecast.probPct, addsL };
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
