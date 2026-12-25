/** What a warning says: its title, what to do, and which plants it is about. */
import { addDays, daysBetween } from '../dates';
import { capital, formatDay, listOf, weekdayName } from '../reasons';
import { isDugUp } from '../schedule/crop';
import { type Placed, type PlotNames, plantsList } from '../tasks';
import type { Alert, DateWindow, ISODate, Problem } from '../types';
import type { DrySpellProblem, Risk } from './weather';

type Text = Pick<Alert, 'title' | 'whatToDo'>;

/** 'today', 'tomorrow', 'Thursday', and from a week ahead 'on Thu 13 May' */
function dayName(date: ISODate, today: ISODate): string {
  const days = daysBetween(today, date);
  if (days === 0) return 'today';
  if (days === 1) return 'tomorrow';
  return days > 1 && days < 7 ? weekdayName(date) : `on ${formatDay(date)}`;
}

/** 'today', 'Thursday and Friday', 'from tomorrow to Friday', and once it has begun 'until Friday' */
function daysName({ from, to }: DateWindow, today: ISODate): string {
  if (from === to) return dayName(from, today);
  if (from < today) return to === today ? 'today' : `until ${dayName(to, today)}`;
  const [first, last] = [dayName(from, today), dayName(to, today)];
  if (addDays(from, 1) === to && !last.startsWith('on ')) return `${first} and ${last}`;
  return `from ${first.replace(/^on /, '')} to ${last.replace(/^on /, '')}`;
}

export function blightText({ window: days, plants }: Risk, today: ISODate): Text {
  const tubers = plants.some(({ ctx }) => isDugUp(ctx.crop));
  const fruit = plants.some(({ ctx }) => !isDugUp(ctx.crop));
  return {
    title: days.to < today ? 'Blight may show now' : `Blight weather ${daysName(days, today)}`,
    whatToDo: [
      'Look over the leaves every day or two, and cut off and bin any with brown patches.',
      tubers &&
        'If it spreads through the potatoes, cut the tops off at the ground and lift them two weeks later.',
      fruit && 'Keep water off the leaves of the tomatoes, and pick what is ripe.',
    ]
      .filter(Boolean)
      .join(' '),
  };
}

export function windText(
  { window: days }: Risk,
  isSevere: boolean,
  today: ISODate,
  { covered, tall }: { covered: boolean; tall: boolean },
): Text {
  return {
    title: `${isSevere ? 'Gales' : 'Strong wind'} ${daysName(days, today)}`,
    whatToDo: [
      tall && 'Check that canes and stakes are firm, and tie in loose stems.',
      covered && 'Weigh down or peg the edges of covers.',
      isSevere && 'Put away anything that could blow about.',
    ]
      .filter(Boolean)
      .join(' '),
  };
}

export const heatText = (
  { window: days }: Risk,
  where: 'inside' | 'outside',
  today: ISODate,
): Text => ({
  title: `${where === 'inside' ? 'Very hot under cover' : 'Hot weather'} ${daysName(days, today)}`,
  whatToDo:
    where === 'inside'
      ? 'Open doors, vents and lids early in the morning. Shade the plants at midday, and water in the evening or first thing.'
      : 'Heat can finish these off early. Water them in the evening or first thing, shade them if you can, and pick what is ready.',
});

const DRY_SPELL_HARM: Record<DrySpellProblem, string> = {
  'blossom-end-rot': 'blossom end rot',
  'fruit-splitting': 'split fruit',
  'common-scab': 'scab on potatoes',
};

export const drySpellText = (problemIds: readonly DrySpellProblem[]): Text => ({
  title: 'A long dry spell',
  whatToDo: `Water deeply and steadily, and do not let the soil swing between dry and soaked. That brings on ${listOf(
    problemIds.map((id) => DRY_SPELL_HARM[id]),
    'and',
  )}.`,
});

/** Birds go for these in winter, when the insects are gone. */
const BIRDS_EAT = 'cabbage-caterpillars';

export function coverText(
  what: 'cover' | 'uncover',
  pests: readonly Pick<Problem, 'id' | 'name'>[],
  until: ISODate,
  /** It is picked before the pest is gone, on a day that is only expected. */
  isPickedFirst: boolean,
): Text {
  const names = pests.map(({ name }) => name.toLowerCase());
  if (what === 'cover') {
    return {
      title: `Cover against ${listOf(names, 'and')}`,
      whatToDo: `Put fine insect mesh over the whole crop, clear of the leaves, and tuck in the edges. Keep it on until ${isPickedFirst ? 'about ' : ''}${formatDay(until)}.`,
    };
  }
  const birds = pests.some(({ id }) => id === BIRDS_EAT)
    ? ' Leave netting on where pigeons are about.'
    : '';
  return {
    title: 'The mesh can come off',
    whatToDo: `The season for ${listOf(names, 'and')} is over.${birds}`,
  };
}

/** 'The potatoes in Beds 2 and 3.' */
export function alertPlants(
  { affects }: Alert,
  plantings: readonly Placed[],
  names: PlotNames,
): string {
  const ids = new Set(affects.map(({ plantingId }) => plantingId));
  const plants = plantings.flatMap(({ planting, ctx }) =>
    ids.has(planting.id)
      ? [
          {
            plantingId: planting.id,
            crop: ctx.crop,
            bedId: planting.bedId ?? undefined,
            isHardeningOff: false,
          },
        ]
      : [],
  );
  return `${capital(plantsList(plants, names))}.`;
}
