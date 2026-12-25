/** A bed's condition at a glance. */
import { daysBetween, inYearlyWindow } from '../dates';
import { formatDay, formatMonth } from '../reasons/format';
import type { Amendment, Bed, Cover, ISODate, Mulch } from '../types';
import {
  greenManureOn,
  isFresh,
  latest,
  ledgerFor,
  type PhReading,
  phOn,
  surfaceOn,
} from './ledger';

export interface ConditionBadge {
  kind:
    | 'covered'
    | 'mulched'
    | 'green-manure'
    | 'manured'
    | 'composted'
    | 'leafmould'
    | 'limed'
    | 'ph'
    | 'fed'
    | 'dug';
  /** 'Manured Nov '26', 'Covered' */
  label: string;
  /** 'With fleece', 'Well-rotted horse manure' */
  detail?: string;
  /** Null when the ledger does not say. */
  since: ISODate | null;
}

export interface BedCondition {
  /** Most telling first. Several fit on a phone, so show the first two or three. */
  badges: ConditionBadge[];
  cover: Cover;
  mulch: Mulch;
  /** Darker, flecked soil on the map: manure or compost went on in the last six months. */
  manured: boolean;
  /**
   * More than five weeks of the growing season since it was last weeded. Only for beds where
   * weeding is being logged, so nobody is told off for not keeping records.
   */
  weedy: boolean;
  ph: PhReading | null;
}

const covers: Record<Exclude<Cover, 'open'>, string> = {
  fleece: 'With fleece',
  mesh: 'With mesh',
  cloche: 'With a cloche',
  coldframe: 'With a cold frame',
  polytunnel: 'By a polytunnel',
  greenhouse: 'By a greenhouse',
};
const mulches: Record<Exclude<Mulch, 'none'>, string> = {
  compost: 'Compost mulch',
  straw: 'Straw mulch',
  woodchip: 'Woodchip mulch',
  membrane: 'Under membrane',
};

/** How long each dated badge is worth showing. */
const dated: [ConditionBadge['kind'], string, Amendment['kind'][], number][] = [
  ['manured', 'Manured', ['manure'], 365],
  ['composted', 'Composted', ['compost'], 365],
  ['leafmould', 'Leaf mould', ['leafmould'], 365],
  ['limed', 'Limed', ['lime'], 730],
];
const brief: [ConditionBadge['kind'], string, Amendment['kind'][], number][] = [
  ['fed', 'Fed', ['fertiliser'], 42],
  ['dug', 'Dug', ['dug'], 90],
];

/** The state of a bed on a day, from its ledger. */
export function conditionOf(
  bed: Pick<Bed, 'id' | 'cover' | 'mulch' | 'createdAt'>,
  amendments: readonly Amendment[],
  today: ISODate,
): BedCondition {
  const ledger = ledgerFor(bed.id, amendments, today);
  const surface = surfaceOn(bed, amendments, today);
  const badges: ConditionBadge[] = [];

  if (surface.cover !== 'open') {
    badges.push({
      kind: 'covered',
      label: 'Covered',
      detail: covers[surface.cover],
      since: surface.coveredOn ?? null,
    });
  }
  if (surface.mulch !== 'none') {
    badges.push({
      kind: 'mulched',
      label: mulches[surface.mulch],
      since: surface.mulchedOn ?? null,
    });
  }

  const green = greenManureOn(ledger, today);
  if (green?.state === 'growing') {
    badges.push({ kind: 'green-manure', label: 'Green manure', ...note(green.sown) });
  }
  if (green?.state === 'resting') {
    badges.push({
      kind: 'green-manure',
      label: `Resting until ${formatDay(green.until)}`,
      detail: 'Green manure cut down',
      since: green.ended.date,
    });
  }

  const add = (list: typeof dated) => {
    for (const [kind, word, kinds, days] of list) {
      const line = latest(ledger, kinds, today, days);
      if (!line) continue;
      const fresh = kind === 'manured' && isFresh(line) ? 'Fresh manure' : undefined;
      const detail = line.material ?? fresh;
      badges.push({
        kind,
        label: `${word} ${formatMonth(line.date)}`,
        ...(detail ? { detail } : {}),
        since: line.date,
      });
    }
  };
  add(dated);
  const ph = phOn(ledger, today);
  if (ph) {
    badges.push({
      kind: 'ph',
      label: `pH ${ph.ph.toFixed(1)}`,
      detail: `Tested ${formatMonth(ph.date)}${ph.reliable ? '' : ', soon after feeding or liming'}`,
      since: ph.date,
    });
  }
  add(brief);

  const weeded = latest(ledger, ['weeded'], today, 365);
  const growing = inYearlyWindow(today, ['04-01', '10-15']);
  const bare = surface.mulch === 'none' && !green;
  return {
    badges,
    cover: surface.cover,
    mulch: surface.mulch,
    manured: latest(ledger, ['manure', 'compost'], today, 183) !== undefined,
    weedy:
      growing && bare && weeded !== undefined && growingDays(weeded.date, today) > WEEDS_BACK_DAYS,
    ph,
  };
}

const WEEDS_BACK_DAYS = 35;

/** Days between two dates that fall in the growing season of the later one. */
function growingDays(from: ISODate, to: ISODate): number {
  const start = `${to.slice(0, 4)}-04-01`;
  return daysBetween(from > start ? from : start, to);
}

const note = (line: Amendment) => ({
  ...(line.material ? { detail: line.material } : {}),
  since: line.date,
});
