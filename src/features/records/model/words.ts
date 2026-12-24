/** What each record says, for the list that is checked before anything is added. */
import { yearOf } from '@/domain/dates';
import { amendmentName, formatAbout } from '@/domain/reasons';
import { titleOf } from '@/domain/schedule';
import type { ISODate, StageKey } from '@/domain/types';
import { formatSize, type LengthUnit, plural } from '@/ui/format';
import type { LedgerEntry } from './file';
import type { Gain, Item } from './plan';

/** 'mid May', or 'mid Oct 2025' in another year than this one. */
const about = (date: ISODate, today: ISODate): string =>
  `${formatAbout(date)}${yearOf(date) === yearOf(today) ? '' : ` ${yearOf(date)}`}`;

const stages: [StageKey, string][] = [
  ['sowIndoors', 'sown indoors'],
  ['sowDirect', 'sown'],
  ['plantOut', 'planted'],
  ['firstHarvest', 'picked from'],
  ['lastHarvest', 'last picked'],
  ['clear', 'cleared'],
];

const gainWords: Record<Gain, string> = {
  place: 'its place in the bed',
  count: 'how many there are',
  dates: 'dates',
  variety: 'the variety',
  failure: 'that it failed',
  note: 'a note',
};

const list = new Intl.ListFormat('en-GB');
const sentence = (words: string) => words && `${words.charAt(0).toUpperCase()}${words.slice(1)}.`;

export function itemTitle(item: Item): string {
  if (item.table === 'plantings') {
    const { crop, entry } = item;
    return titleOf(crop ?? { name: entry.cropId }, entry.varietyName);
  }
  return item.table === 'amendments' ? amendmentName(item.entry.kind) : item.entry.name;
}

/** 'with mesh', 'pH 6.5', 'horse manure', 'fresh' … whatever a line about a bed says. */
function workWords(entry: LedgerEntry): string {
  const { cover, mulch, ph, material, fresh, amount } = entry;
  return [
    cover && `with ${cover === 'coldframe' ? 'a cold frame' : cover}`,
    mulch && `with ${mulch}`,
    ph !== undefined && `pH ${ph.toFixed(1)}`,
    material,
    fresh !== undefined && (fresh ? 'fresh' : 'well rotted'),
    amount,
  ]
    .filter(Boolean)
    .join(', ');
}

/** What the user should know before ticking it. */
function warningOf(item: Item): string {
  if (item.state !== 'change') return '';
  const { isDoubtful, standsOn } = item;
  return [
    isDoubtful && 'You have something like this already. Tick it only if this is another one.',
    standsOn === null && 'It would lie partly off your plot, so move it afterwards.',
    standsOn && `It would stand on ${standsOn}, so move it afterwards.`,
  ]
    .filter(Boolean)
    .join(' ');
}

export function itemDetail(item: Item, today: ISODate, unit?: LengthUnit): string {
  return [warningOf(item), factsOf(item, today, unit)].filter(Boolean).join(' ');
}

function factsOf(item: Item, today: ISODate, unit?: LengthUnit): string {
  if (item.table === 'gone') return 'Taken off the map.';
  if (item.table === 'areas' || item.table === 'structures') {
    return `New on the map, about ${formatSize(item.entry.shape, unit)}.`;
  }
  if (item.table === 'amendments') {
    const { date, notes } = item.entry;
    return [sentence(workWords(item.entry)), sentence(`about ${about(date, today)}`), notes]
      .filter(Boolean)
      .join(' ');
  }
  const { actual, plantCount, failed, notes } = item.entry;
  const dates = stages.flatMap(([stage, word]) => {
    const date = actual[stage];
    return date ? `${word} about ${about(date, today)}` : [];
  });
  const gains = item.state === 'change' && item.change.op === 'fill' ? item.change.gains : [];
  return [
    gains.length > 0 &&
      `In the app already. This adds ${list.format(gains.map((g) => gainWords[g]))}.`,
    dates.length > 0 ? sentence(dates.join(', ')) : 'No dates.',
    plantCount !== undefined && `${plural(plantCount, 'plant')}.`,
    failed && 'It failed.',
    notes,
  ]
    .filter(Boolean)
    .join(' ');
}
