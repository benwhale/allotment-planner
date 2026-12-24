/** What each record says, for the list that is checked before anything is added. */
import { yearOf } from '@/domain/dates';
import { amendmentName, formatAbout } from '@/domain/reasons';
import { titleOf } from '@/domain/schedule';
import type { ISODate, StageKey } from '@/domain/types';
import { formatSize, type LengthUnit, plural } from '@/ui/format';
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

export function itemDetail(item: Item, today: ISODate, unit?: LengthUnit): string {
  if (item.table === 'gone') return 'Taken off the map.';
  if (item.table === 'areas' || item.table === 'structures') {
    return `New on the map, about ${formatSize(item.entry.shape, unit)}.`;
  }
  const { entry } = item;
  if (item.table === 'amendments') {
    return [sentence(`about ${about(item.entry.date, today)}`), entry.notes]
      .filter(Boolean)
      .join(' ');
  }
  const { actual, plantCount, failed } = item.entry;
  const dates = stages.flatMap(([stage, word]) => {
    const date = actual[stage];
    return date ? `${word} about ${about(date, today)}` : [];
  });
  const isFilled = item.state === 'change' && item.change.op === 'fill';
  const gains = isFilled && item.change.op === 'fill' ? item.change.gains : [];
  return [
    isFilled && `In the app already. This adds ${list.format(gains.map((g) => gainWords[g]))}.`,
    sentence(dates.join(', ')),
    plantCount !== undefined && `${plural(plantCount, 'plant')}.`,
    failed && 'It failed.',
    entry.notes,
  ]
    .filter(Boolean)
    .join(' ');
}
