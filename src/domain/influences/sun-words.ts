/** What is said about the sun on a bed, in its sheet and in the list of the layer "Sun". */
import { capital, plural } from '../reasons/format';
import { type BedSun, type Shade, type SunLevel, sunLevel } from './sun-hours';

/** By the sun at midsummer, gardeners tell full sun from shade. */
export const MIDSUMMER = 6;
/** When the first sowings go out. The sun of September stands as high as that of March. */
const SPRING = 3;

const levels: Record<SunLevel, string> = {
  full: 'full sun',
  part: 'part shade',
  shade: 'shade',
};

const parts: Record<Shade['when'], string> = {
  morning: ', mostly in the morning',
  midday: ', mostly around midday',
  afternoon: ', mostly in the afternoon',
  day: '',
};

/** 'about 9 hours' */
export const aboutHours = (hours: number): string =>
  Math.round(hours) < 1 ? 'less than an hour' : `about ${plural(Math.round(hours), 'hour')}`;

/** What to call a bed, from its sun in every month of the year. */
export function midsummerWords(year: readonly BedSun[]): string {
  const hours = year[MIDSUMMER - 1]?.hours ?? 0;
  return `On a clear day in June it gets ${aboutHours(hours)} of sun, which counts as ${levels[sunLevel(hours)]}.`;
}

/** Something that shades a bed, with how much of the sun it takes in summer and in spring. */
export interface ShadeWords extends Pick<Shade, 'kind' | 'id' | 'name'> {
  words: string;
}

/** What shades a bed when things grow, from its sun in every month. The worst in summer is first. */
export function shadesInWords(year: readonly BedSun[]): ShadeWords[] {
  const [summer, spring] = [MIDSUMMER, SPRING].map((month) => year[month - 1]?.shades ?? []) as [
    Shade[],
    Shade[],
  ];
  const onlyInSpring = spring.filter(({ id }) => !summer.some((shade) => shade.id === id));
  return [...summer, ...onlyInSpring].map((shade) => {
    const { kind, id, name, hours, when } = shade;
    const inSpring = spring.find((other) => other.id === id);
    const words =
      shade === inSpring
        ? `${aboutHours(hours)} in March${parts[when]}`
        : `${aboutHours(hours)} in June${parts[when]}${inSpring ? `, and ${Math.round(inSpring.hours)} in March` : ''}`;
    return { kind, id, name, words: capital(words) };
  });
}
