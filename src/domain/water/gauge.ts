/** What the user reads off a rain gauge, against what the weather service saw. */

import { clockAt } from '../clock';
import { addDays, daysBetween } from '../dates';
import type { ISODate, RainReading } from '../types';
import type { DayWeather } from './timeline';

const total = (values: number[]) => values.reduce((a, b) => a + b, 0);

/**
 * Puts the gauge's rain in place of the service's. The gauge knows how much fell until it was read,
 * and the service when, so from one reading to the next the service's rain is scaled to what was in
 * the gauge. That stretch starts at the hour of the reading before: rain later on that day is in the
 * next reading, and counts once. After the last reading the service has the word.
 */
export function withGauge(
  days: readonly DayWeather[],
  rainReadings: readonly RainReading[],
  timeZone: string,
): DayWeather[] {
  const rows = new Map(
    [...rainReadings]
      .sort((a, b) => a.createdAt - b.createdAt)
      .map(({ date, mm, createdAt }) => {
        // All rows of a reading are made when it is read, and an undo brings them back as they were.
        const read = clockAt(createdAt, timeZone);
        return [date, { mm, readOn: read.date, until: read.date === date ? read.hour : 24 }];
      }),
  );
  const covered = days.map((day) => {
    const row = rows.get(day.date);
    if (!row) return null;
    const next = rows.get(addDays(day.date, 1));
    const hours = day.fallenByHourMm;
    return {
      ...row,
      // Without the hours there is no telling what fell after it was read.
      seenMm: hours ? total(hours.slice(0, row.until)) : day.fallenMm,
      afterMm: hours?.slice(row.until) ?? [],
      /** The next reading, if it has the rest of the day in it. */
      nextReadOn: next && next.readOn > row.readOn ? next.readOn : null,
    };
  });

  /** For each reading, what was in the gauge and what the service saw over the same time. */
  const readings = new Map<ISODate, { mm: number; seenMm: number }>();
  const add = (readOn: ISODate, mm: number, seenMm: number) => {
    const sum = readings.get(readOn) ?? { mm: 0, seenMm: 0 };
    readings.set(readOn, { mm: sum.mm + mm, seenMm: sum.seenMm + seenMm });
  };
  for (const part of covered) {
    if (part) add(part.readOn, part.mm, part.seenMm);
    if (part?.nextReadOn) add(part.nextReadOn, 0, total(part.afterMm));
  }
  /** Null when the service saw none of it, so that there is nothing to scale. */
  const scaleOf = (readOn: ISODate): number | null => {
    const { mm, seenMm } = readings.get(readOn) ?? { mm: 0, seenMm: 0 };
    return seenMm > 0 ? mm / seenMm : null;
  };

  return days.map((day, i) => {
    const part = covered[i];
    if (!part) return day;
    const { date, et0Mm, fallenByHourMm: hours, forecast } = day;
    const scale = scaleOf(part.readOn);
    const inGaugeMm = scale === null ? part.mm : part.seenMm * scale;
    if (!hours) return { date, et0Mm, rainMm: inGaugeMm, fallenMm: inGaugeMm, source: 'gauge' };

    const laterScale = part.nextReadOn ? (scaleOf(part.nextReadOn) ?? 0) : 1;
    const afterMm = part.afterMm.map((mm) => mm * laterScale);
    const fallenMm = inGaugeMm + total(afterMm);
    const measured: DayWeather = {
      date,
      et0Mm,
      rainMm: fallenMm + day.rainMm - day.fallenMm,
      fallenMm,
      source: 'gauge',
      ...(forecast ? { forecast } : {}),
    };
    // Nobody knows the hour of rain that the service missed.
    if (scale !== null || part.mm === 0) {
      const beforeMm = hours.slice(0, part.until).map((mm) => mm * (scale ?? 0));
      measured.fallenByHourMm = [...beforeMm, ...afterMm];
    }
    return measured;
  });
}

/**
 * A rain gauge emptied every few days holds one total for all of them. This shares it out over the
 * days since the last look, following the weather service's pattern of wet and dry days. The shares
 * add up to the total, to a tenth of a millimetre.
 */
export function spreadGaugeTotal(input: {
  totalMm: number;
  /** First and last day the gauge was collecting. */
  from: ISODate;
  to: ISODate;
  /** From a timeline made without the gauge. Only rain that has fallen counts. */
  days: readonly Pick<DayWeather, 'date' | 'fallenMm'>[];
}): { date: ISODate; mm: number }[] {
  const { totalMm, from, to, days } = input;
  const fallen = new Map(days.map((d) => [d.date, d.fallenMm]));
  const count = Math.max(1, daysBetween(from, to) + 1);
  const dates = Array.from({ length: count }, (_, i) => addDays(from, i));
  const seen = total(dates.map((date) => fallen.get(date) ?? 0));
  const tenths = (mm: number) => Math.round(mm * 10);
  let soFar = 0;
  let given = 0;
  return dates.map((date) => {
    // Rain the service missed altogether goes on the last day, when the user saw it.
    soFar += seen > 0 ? (fallen.get(date) ?? 0) / seen : Number(date === dates.at(-1));
    const share = tenths(totalMm * soFar) - given;
    given += share;
    return { date, mm: share / 10 };
  });
}
