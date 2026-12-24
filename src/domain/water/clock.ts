/** What time it was at the plot when something was written down. */
import type { ISODate } from '../types';

const DAY_MS = 86_400_000;
/** Making a formatter is slow on a phone, and a plot has one time zone. */
const formats = new Map<string, Intl.DateTimeFormat>();

function formatFor(timeZone: string): Intl.DateTimeFormat {
  let format = formats.get(timeZone);
  if (!format) {
    format = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
    });
    formats.set(timeZone, format);
  }
  return format;
}

/** The hour at the plot, 0 to 23, when the moment falls on that date there. Otherwise null. */
export function hourOn(date: ISODate, epochMs: number, timeZone: string): number | null {
  if (Math.abs(epochMs - Date.parse(`${date}T12:00:00Z`)) > 2 * DAY_MS) return null;
  const parts = formatFor(timeZone).formatToParts(epochMs);
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  if (`${part('year')}-${part('month')}-${part('day')}` !== date) return null;
  return Number(part('hour'));
}
