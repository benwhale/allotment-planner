/** What a month is for: the jobs of the plan, what there is to pick, and what else can be started. */
import { addDays, monthOf, yearOf } from '@/domain/dates';
import { type Foreseen, windowWords } from '@/domain/forecast';
import { formatDay, formatRange } from '@/domain/reasons/format';
import { seasonAfter } from '@/domain/rotation';
import {
  bestWays,
  expectationOf,
  firstStage,
  isPerennial,
  isSeasonTooShort,
  lastStartDate,
  methodOf,
  stageWords,
  startWindow,
  titleOf,
} from '@/domain/schedule';
import { isUsedUp } from '@/domain/seeds';
import type {
  Bed,
  Crop,
  DateWindow,
  FrostDates,
  GrowItem,
  ISODate,
  SeedPacket,
  Variety,
} from '@/domain/types';
import { type TimelineInput, timelineOf } from '../timeline/model';

export interface CalendarInput extends TimelineInput {
  crops: readonly Crop[];
  varietyOf: (cropId: string, varietyId: string | undefined) => Variety | undefined;
  items: readonly GrowItem[];
  packets: readonly SeedPacket[];
  frost: FrostDates;
}

export interface CalendarRow {
  key: string;
  kind: 'planting' | 'tree' | 'crop';
  id: string;
  crop: Crop;
  title: string;
  aside: string | undefined;
  words: string;
}

type Start = 'sowIndoors' | 'sowDirect' | 'plantOut';

/** Why a crop is one of the owner's: the first of these that is true. */
type Mine = 'plan' | 'list' | 'box' | 'grown';

export interface Choice extends CalendarRow {
  start: Start;
  /** The best time for it is over. */
  isLate: boolean;
  mine: Mine | null;
}

/** The month that comes next with this number, the one that it is now included. */
export function monthAhead(month: number, today: ISODate): DateWindow {
  const year = yearOf(today) + (month < monthOf(today) ? 1 : 0);
  const from = `${year}-${String(month).padStart(2, '0')}-01`;
  return { from, to: addDays(`${addDays(from, 32).slice(0, 8)}01`, -1) };
}

const overlaps = (a: DateWindow, b: DateWindow): boolean => a.from <= b.to && b.from <= a.to;

const STARTS: readonly Start[] = ['sowIndoors', 'sowDirect', 'plantOut'];
const bedNameOf = (beds: readonly Bed[], id: string | null | undefined): string | undefined =>
  beds.find((bed) => bed.id === id)?.name;

/** A job that is late is one for this month. */
const whenDue = ({ from, to }: DateWindow, today: ISODate): DateWindow => ({
  from,
  to: to < today ? today : to,
});

function jobsOf({ planting, ctx }: Foreseen, input: CalendarInput, month: DateWindow) {
  const { crop, variety, today } = ctx;
  const e = expectationOf(planting, ctx);
  if (e.lapsed || planting.failed || planting.actual.clear) return [];
  return STARTS.flatMap((stage): (CalendarRow & { from: ISODate })[] => {
    const at = e.get(stage);
    if (!at || at.state === 'done' || at.state === 'skipped') return [];
    if (!overlaps(whenDue(at.due, today), month)) return [];
    const { todo } = stageWords(stage, crop, methodOf(crop, planting.methodId));
    const when = windowWords(stage, at.due, today);
    return [
      {
        key: `${planting.id} ${stage}`,
        kind: 'planting',
        id: planting.id,
        crop,
        title: titleOf(crop, variety?.name ?? planting.varietyName),
        aside: bedNameOf(input.beds, planting.bedId),
        words: at.due.to < today ? `${todo} soon. It was planned for ${when}.` : `${todo} ${when}.`,
        from: at.due.from,
      },
    ];
  });
}

/** What the plan has to sow, plant and plant out in a month, soonest first. */
export const jobsIn = (input: CalendarInput, month: DateWindow): CalendarRow[] =>
  input.forecasts.plantings
    .flatMap((one) => jobsOf(one, input, month))
    .sort((a, b) => a.from.localeCompare(b.from) || a.title.localeCompare(b.title));

/** What there is to pick, by the bars of the timeline, so that both always have the same crops. */
export function readyIn(input: CalendarInput, month: DateWindow): CalendarRow[] {
  const rows = timelineOf(input, yearOf(month.from)).groups.flatMap(({ bed, rows }) =>
    rows.flatMap((row): CalendarRow[] => {
      const harvests = row.spans.filter(({ look }) => look === 'harvest');
      // The harvest that was planned says nothing where there is a real one.
      const real = harvests.filter(({ isPlanned }) => !isPlanned);
      const found = (real.length > 0 ? real : harvests).find(({ from, to }) =>
        overlaps({ from: from ?? '', to: to ?? '9999' }, month),
      );
      if (!found?.from || !found.to || found.to < input.today) return [];
      const { kind, id, crop, title } = row;
      const span = formatRange({ from: found.from, to: found.to }, { about: true });
      const ahead = found.isPlanned && kind === 'planting' ? 'Planned to be ready' : 'Ready';
      // What it says of today is no answer to what there is in another month.
      const isNow = month.from <= input.today && !found.isPlanned;
      const words = isNow ? row.words : `${ahead} ${span}.`;
      return [{ key: id, kind, id, crop, title, aside: bed?.name, words }];
    }),
  );
  return rows.sort((a, b) => a.title.localeCompare(b.title));
}

/** The varieties that the owner has or wants of a crop, when that is just one. */
function varietyIn({ items, packets, varietyOf }: CalendarInput, crop: Crop) {
  const ids = [...items, ...packets]
    .filter(({ cropId }) => cropId === crop.id)
    .map(({ varietyId }) => varietyId);
  return new Set(ids).size === 1 ? varietyOf(crop.id, ids[0]) : undefined;
}

function mineIn({ forecasts, items, packets }: CalendarInput, season: number) {
  const plantings = forecasts.plantings.map(({ planting }) => planting);
  const planned = plantings.filter((p) => p.seasonYear === season && !p.failed);
  const ids = (rows: readonly { cropId: string }[]) => new Set(rows.map(({ cropId }) => cropId));
  const plan = ids(planned);
  const list = ids(items.filter(({ seasonYear }) => seasonYear === season));
  const box = ids(packets.filter((packet) => !isUsedUp(packet)));
  const grown = ids(plantings);
  // What stands for years is not started again because it is there.
  const standing = ids(plantings.filter((p) => !p.failed && !p.actual.clear));
  return (crop: Crop): Mine | null => {
    const { id } = crop;
    if (isPerennial(crop) && standing.has(id)) return list.has(id) ? 'list' : null;
    if (plan.has(id)) return 'plan';
    if (list.has(id)) return 'list';
    if (box.has(id)) return 'box';
    return grown.has(id) ? 'grown' : null;
  };
}

/**
 * Every crop that is worth starting in a month, by the way that it is started. The dates are those
 * of its page and of the seed box: its best time here, and the very last day after that.
 */
export function choicesIn(input: CalendarInput, month: DateWindow): Choice[] {
  const { crops, frost, today } = input;
  const year = yearOf(month.from);
  const isNow = month.from < today;
  const open = { from: isNow ? today : month.from, to: month.to };
  const mineOf = mineIn(input, seasonAfter(month.from));
  return crops
    .flatMap((crop): Choice[] => {
      const variety = varietyIn(input, crop);
      const ways = bestWays({ crop, variety }).flatMap((method): Choice[] => {
        const choice = { crop, variety, method };
        for (const opens of [year - 1, year]) {
          if (isSeasonTooShort(choice, frost, opens)) continue;
          const best = startWindow(choice, frost, opens);
          const last = lastStartDate(choice, frost, opens);
          if (!overlaps({ from: best.from, to: last }, open)) continue;
          const isLate = best.to < open.from;
          return [
            {
              key: `${crop.id} ${firstStage(method)}`,
              kind: 'crop',
              id: crop.id,
              crop,
              title: titleOf(crop, variety?.name),
              aside: undefined,
              words: isLate
                ? `Late, but worth doing until ${formatDay(last)}.`
                : `Best ${formatRange(best, { about: true })}.`,
              start: firstStage(method),
              isLate,
              mine: mineOf(crop),
            },
          ];
        }
        return [];
      });
      // One row for crowns and plants in pots alike: the first way that is in its best time.
      return STARTS.flatMap((start) => {
        const same = ways.filter((way) => way.start === start);
        return same.find((way) => !way.isLate) ?? same[0] ?? [];
      });
    })
    .sort((a, b) => a.title.localeCompare(b.title));
}

/** The months in which the plan has something to sow or plant. */
export const busyMonths = (input: CalendarInput): number[] =>
  Array.from({ length: 12 }, (_, i) => i + 1).filter(
    (month) => jobsIn(input, monthAhead(month, input.today)).length > 0,
  );
