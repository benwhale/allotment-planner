/** The crop list: which crops it shows, in what order and under which headings. */
import { type Catalogue, type CropMatch, searchCrops } from '@/data/crops';
import { daysBetween } from '@/domain/dates';
import { small } from '@/domain/reasons';
import { rotationGroups } from '@/domain/rotation';
import { nextStart, otherWays, type Start, startWords } from '@/domain/schedule';
import type { Crop, FrostDates, ISODate, RotationGroup } from '@/domain/types';

export interface Entry extends CropMatch {
  start: Start;
  /** Only some varieties can be started like this, and the others have to wait. */
  isForSome: boolean;
}

/** 'Sow outdoors now, until mid Jul', 'Some varieties: sow outdoors now, until mid Nov' */
export function whenWords({ crop, start, isForSome }: Entry, today: ISODate): string {
  const words = startWords(crop, start, today);
  return isForSome ? `Some varieties: ${small(words)}` : words;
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

const isSoon = ({ isOpen, window }: Start, today: ISODate): boolean =>
  !isOpen && daysBetween(today, window.from) <= SOON_DAYS;

/** A crop with its next start. Broad beans in November are for some varieties, and worth a line. */
function entryOf(match: CropMatch, frost: FrostDates, today: ISODate): Entry {
  const { crop, variety } = match;
  const start = nextStart({ crop, variety }, frost, today);
  const isNear = (some: Start) => some.isOpen || isSoon(some, today);
  if (variety || isNear(start)) return { ...match, start, isForSome: false };
  const [first] = otherWays({ crop })
    .map((method) => nextStart({ crop, method }, frost, today))
    .filter(isNear)
    .sort((a, b) => a.window.from.localeCompare(b.window.from));
  return { ...match, start: first ?? start, isForSome: first !== undefined };
}

/** The crops under each heading. A search looks through all of them, best match first. */
export function cropGroups(
  catalogue: Crops,
  { show, search }: { show: Show; search: string },
  frost: FrostDates,
  today: ISODate,
): Group[] {
  const entries = (found: readonly CropMatch[]): Entry[] =>
    found.map((match) => entryOf(match, frost, today));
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
  return [
    { title: 'Start now', entries: all.filter(({ start }) => start.isOpen).sort(by(closing)) },
    {
      title: 'In the next four weeks',
      entries: all
        .filter(({ start }) => isSoon(start, today))
        .sort(by(({ window }) => window.from)),
    },
  ];
}
