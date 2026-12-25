/** What is said about the sun on a bed: in its sheet, and after its name in the layer "Sun". */
import { capital, listOf, MONTH_NAMES, plural } from '../reasons/format';
import {
  type BedSun,
  NOTABLE_HOURS,
  type PartOfDay,
  type Shade,
  type SunLevel,
  sunLevel,
} from './sun-hours';

/** By the sun at midsummer, gardeners tell full sun from shade. */
export const MIDSUMMER = 6;
/** When the first sowings go out. The sun of September stands as high as that of March. */
const SPRING = 3;
const MIDWINTER = 12;

const levels: Record<SunLevel, string> = {
  full: 'full sun',
  part: 'part shade',
  shade: 'shade',
};

const parts: Record<PartOfDay, string> = {
  morning: ', mostly in the morning',
  midday: ', mostly around midday',
  afternoon: ', mostly in the afternoon',
  day: '',
};

/** 'about 9 hours' */
export const aboutHours = (hours: number): string =>
  Math.round(hours) < 1 ? 'less than an hour' : `about ${plural(Math.round(hours), 'hour')}`;

/** What to call a bed, and the least it gets, from its sun in every month of the year. */
export function sunInWords(year: readonly BedSun[]): string {
  const [summer = 0, winter = 0] = [MIDSUMMER, MIDWINTER].map((month) => year[month - 1]?.hours);
  return (
    `On a clear day in June it gets ${aboutHours(summer)} of sun, which counts as ` +
    `${levels[sunLevel(summer)]}. In December it gets ${aboutHours(winter)}.`
  );
}

/** One month of it, for a list: 'Full sun, about 9 hours on a clear day in June' */
export const sunOfMonth = (hours: number, month: number): string =>
  `${capital(levels[sunLevel(hours)])}, ${aboutHours(hours)} on a clear day in ${MONTH_NAMES[month - 1]}`;

/** Whether a bed loses sun worth a mention in any month, to one thing or to several small ones. */
export const isShaded = (year: readonly BedSun[]): boolean =>
  year.some(
    ({ hours, openHours, shades }) => shades.length > 0 || openHours - hours >= NOTABLE_HOURS,
  );

/** Whether several things shade it at once, so that their hours add up to more than it loses. */
export const shadesOverlap = (year: readonly BedSun[]): boolean =>
  year.some(({ hours, openHours, shades }) => {
    const alone = shades.reduce((sum, shade) => sum + shade.hours, 0);
    return alone - (openHours - hours) >= 1;
  });

/** Something that shades a bed, with how much of the sun it takes and when. */
export interface ShadeWords extends Pick<Shade, 'kind' | 'id' | 'name'> {
  words: string;
}

/**
 * What shades a bed, from its sun in every month. What does so in June comes first, the worst at the
 * top, and then what only the lower sun of the rest of the year meets.
 */
export function shadesInWords(year: readonly BedSun[]): ShadeWords[] {
  const things = new Map<string, MonthOfShade[]>();
  year.forEach(({ shades }, i) => {
    for (const shade of shades) {
      things.set(shade.id, [...(things.get(shade.id) ?? []), { ...shade, month: i + 1 }]);
    }
  });
  const inMonth = (months: MonthOfShade[], month: number) => months.find((m) => m.month === month);
  const worst = (months: MonthOfShade[]) =>
    months.reduce((most, month) => (month.hours > most.hours ? month : most));
  const found = [...things.values()].map((months) => ({
    months,
    worst: worst(months),
    june: inMonth(months, MIDSUMMER),
    march: inMonth(months, SPRING),
  }));
  return found
    .sort((a, b) => (b.june?.hours ?? 0) - (a.june?.hours ?? 0) || b.worst.hours - a.worst.hours)
    .map(({ months, worst, june, march }) => ({
      kind: worst.kind,
      id: worst.id,
      name: worst.name,
      words: june ? inSummer(june, march) : outOfSummer(months, worst),
    }));
}

type MonthOfShade = Shade & { month: number };

/** 'About 2 hours in June, mostly in the morning, and 3 in March' */
function inSummer(june: Shade, march: Shade | undefined): string {
  const spring = march ? `, and ${Math.round(march.hours)} in March` : '';
  return capital(`${aboutHours(june.hours)} in June${parts[june.when]}${spring}`);
}

/** 'From October to February, up to 5 hours a day, mostly around midday' */
function outOfSummer(months: MonthOfShade[], worst: MonthOfShade): string {
  const when = spans(months.map(({ month }) => month));
  const most = parts[worst.when];
  return months.length === 1
    ? capital(`${aboutHours(worst.hours)} ${when}${most}`)
    : capital(`${when}, up to ${plural(Math.round(worst.hours), 'hour')} a day${most}`);
}

/** 'from October to February', or 'from March to May and in September' when there is a gap. */
function spans(months: readonly number[]): string {
  const isIn = (month: number) => months.includes(month);
  const after = (month: number) => (month % 12) + 1;
  const firsts = months.filter((month) => !months.some((other) => after(other) === month));
  const runs = firsts.map((first) => {
    let last = first;
    while (isIn(after(last))) last = after(last);
    const [from, to] = [MONTH_NAMES[first - 1], MONTH_NAMES[last - 1]];
    return first === last ? `in ${from}` : `from ${from} to ${to}`;
  });
  return listOf(runs, 'and');
}

/** How a bed lies at one time of day, from the share of it that is in the sun. */
export const litWords = (share: number): string =>
  share >= 0.9 ? 'in the sun' : share <= 0.1 ? 'in shade' : 'partly in shade';
