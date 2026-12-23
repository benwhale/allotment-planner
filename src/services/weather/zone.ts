/** Local dates and hours for many moments at once. */
import type { PlotTime } from '@/domain/weather';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/**
 * Open-Meteo labels a whole reply with today's distance from UTC, so hours on the far side of a
 * clock change would be an hour out. This reads each hour in the real zone instead. It looks the
 * offset up twice a day, and hour by hour only on the day the clocks change, because asking for
 * thousands of hours is slow on a phone.
 */
export function localTimeIn(timeZone: string): (epochMs: number) => PlotTime {
  const format = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
  const offsetAt = (epochMs: number) => {
    const parts = format.formatToParts(epochMs);
    const part = (type: string) => Number(parts.find((p) => p.type === type)?.value);
    const local = Date.UTC(
      part('year'),
      part('month') - 1,
      part('day'),
      part('hour'),
      part('minute'),
    );
    return local - Math.floor(epochMs / 60_000) * 60_000;
  };
  const offsets = new Map<number, number | null>(); // UTC day → offset, or null when it changes
  return (epochMs) => {
    const day = Math.floor(epochMs / DAY);
    let offset = offsets.get(day);
    if (offset === undefined) {
      const [start, end] = [offsetAt(day * DAY), offsetAt((day + 1) * DAY)];
      offset = start === end ? start : null;
      offsets.set(day, offset);
    }
    const local = new Date(epochMs + (offset ?? offsetAt(epochMs))).toISOString();
    return { date: local.slice(0, 10), hour: Number(local.slice(11, 13)) };
  };
}
