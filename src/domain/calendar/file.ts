/** Writes a calendar file (iCalendar, RFC 5545) that any phone can read. */
import { formatDay } from '../reasons';
import type { PlotNames } from '../tasks';
import type { ISODate } from '../types';
import { type HowWords, type Visit, visitLines, visitTitle } from './visits';

const LINE_BYTES = 75;
const RINGS_FOR = 'PT30M';

const bytesOf = (char: string): number => {
  const code = char.codePointAt(0) ?? 0;
  return code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
};

/** No line may be longer than 75 bytes. The rest goes on in the next one, after a space. */
function fold(line: string): string {
  let folded = '';
  let length = 0;
  for (const char of line) {
    const size = bytesOf(char);
    if (length + size > LINE_BYTES) {
      folded += '\r\n ';
      length = 1;
    }
    folded += char;
    length += size;
  }
  return folded;
}

const escaped = (text: string): string =>
  text.replace(/[\\;,]/g, (char) => `\\${char}`).replace(/\r\n|\r|\n/g, '\\n');

const compact = (day: ISODate): string => day.replaceAll('-', '');
/** Without a time zone, so it rings at that hour wherever the phone is, in summer time as well. */
const atHour = (day: ISODate, hour: number): string =>
  `${compact(day)}T${String(hour).padStart(2, '0')}0000`;
const stamp = (epochMs: number): string =>
  new Date(epochMs).toISOString().replace(/[-:]|\.\d+/g, '');

/**
 * One event for each visit, which rings when it starts. Each week has a fixed id and a number that
 * rises with every file, so that a calendar that can tell puts the new one in place of the old.
 */
export function calendarFile(
  visits: readonly Visit[],
  {
    hour,
    names,
    today,
    now,
    how,
  }: { hour: number; names: PlotNames; today: ISODate; now: number; how?: HowWords },
): string {
  const note = `Saved from your allotment planner on ${formatDay(today)} ${today.slice(0, 4)}. What you do or change there since then is not in here.`;
  const events = visits.flatMap((visit) => {
    const title = escaped(visitTitle(visit, names));
    const lines = visitLines(visit, names, how).map((line) => `• ${line}`);
    return [
      'BEGIN:VEVENT',
      `UID:visit-${visit.week}@allotment-planner`,
      `DTSTAMP:${stamp(now)}`,
      `SEQUENCE:${Math.floor(now / 60_000)}`,
      `DTSTART:${atHour(visit.date, hour)}`,
      `DURATION:${RINGS_FOR}`,
      `SUMMARY:${title}`,
      `DESCRIPTION:${escaped([...lines, '', note].join('\n'))}`,
      'TRANSP:TRANSPARENT',
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${title}`,
      'TRIGGER:PT0S',
      'END:VALARM',
      'END:VEVENT',
    ];
  });
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Allotment planner//Jobs//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:Allotment',
    ...events,
    'END:VCALENDAR',
    '',
  ]
    .map(fold)
    .join('\r\n');
}
