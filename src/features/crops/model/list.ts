/** The crop list: which crops it shows, in what order and under which headings. */
import { type Catalogue, type CropMatch, searchCrops } from '@/data/crops';
import { daysBetween } from '@/domain/dates';
import { rotationGroups } from '@/domain/rotation';
import { nextStart, type Start } from '@/domain/schedule';
import type { Crop, FrostDates, ISODate, RotationGroup } from '@/domain/types';

export interface Entry extends CropMatch {
  start: Start;
}

export interface Group {
  title: string;
  entries: Entry[];
}

export type Show = 'all' | 'now' | 'own' | Crop['category'];

const SHOWS: readonly { value: Show; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'now', label: 'Start now' },
  { value: 'veg', label: 'Vegetables' },
  { value: 'fruit', label: 'Fruit' },
  { value: 'herb', label: 'Herbs' },
  { value: 'flower', label: 'Flowers' },
  { value: 'green-manure', label: 'Green manures' },
  { value: 'own', label: 'Yours' },
];

type Crops = Pick<Catalogue, 'crops' | 'isCustom'>;

const isShown = (show: Show, crop: Crop, { isCustom }: Crops): boolean =>
  show === 'own' ? isCustom(crop.id) : show === 'all' || show === 'now' || crop.category === show;

/** The choices that have something behind them. */
export const showsOf = (catalogue: Crops) =>
  SHOWS.filter(({ value }) => catalogue.crops.some((crop) => isShown(value, crop, catalogue)));

/** What the address asks for, or everything. */
export const showFrom = (text: string | null, catalogue: Crops): Show =>
  showsOf(catalogue).find(({ value }) => value === text)?.value ?? 'all';

/** Crops that can be started this soon are worth getting ready for. */
const SOON_DAYS = 28;

/** The crops under each heading. A search looks through all of them, best match first. */
export function cropGroups(
  catalogue: Crops,
  { show, search }: { show: Show; search: string },
  frost: FrostDates,
  today: ISODate,
): Group[] {
  const entries = (found: readonly CropMatch[]): Entry[] =>
    found.map((match) => ({
      ...match,
      start: nextStart({ crop: match.crop, variety: match.variety }, frost, today),
    }));
  if (search.trim()) {
    return filled([
      { title: 'Crops found', entries: entries(searchCrops(catalogue.crops, search)) },
    ]);
  }
  const all = entries(
    catalogue.crops.filter((crop) => isShown(show, crop, catalogue)).map((crop) => ({ crop })),
  );
  if (show === 'now') return filled(startingSoon(all, today));
  if (show !== 'veg') {
    const title = SHOWS.find(({ value }) => value === show)?.label ?? '';
    return filled([{ title: show === 'all' ? 'All crops' : title, entries: all }]);
  }
  return filled(
    (Object.keys(rotationGroups) as RotationGroup[]).map((group) => ({
      title: rotationGroups[group].name,
      entries: all.filter(({ crop }) => crop.rotationGroup === group),
    })),
  );
}

const filled = (groups: Group[]) => groups.filter(({ entries }) => entries.length > 0);

/** What closes first comes first, by the day that its row names, and then what opens first. */
function startingSoon(all: readonly Entry[], today: ISODate): Group[] {
  const by = (dateOf: (start: Start) => ISODate) => (a: Entry, b: Entry) =>
    dateOf(a.start).localeCompare(dateOf(b.start));
  const closing = ({ bestUntil, window }: Start) => (bestUntil < today ? window.to : bestUntil);
  const isSoon = ({ start }: Entry) =>
    !start.isOpen && daysBetween(today, start.window.from) <= SOON_DAYS;
  return [
    { title: 'Start now', entries: all.filter(({ start }) => start.isOpen).sort(by(closing)) },
    {
      title: 'In the next four weeks',
      entries: all.filter(isSoon).sort(by(({ window }) => window.from)),
    },
  ];
}
