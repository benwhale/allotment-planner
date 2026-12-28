/** What a bed's condition means for a crop, and for the next thing done to the soil. */
import { addDays, daysBetween } from '../dates';
import { formatMonth, plural } from '../reasons/format';
import { countsAs } from '../rotation/groups';
import type { Amendment, Bed, Crop, ISODate, Reason } from '../types';
import {
  fedOn,
  greenManureOn,
  isFresh,
  isOrganic,
  latest,
  ledgerFor,
  PH_LASTS_DAYS,
  PH_SETTLES_DAYS,
  phFor,
  phOn,
  restDaysOf,
  upsetsPh,
} from './ledger';

export interface ConditionAdvice {
  rule:
    | 'fresh-manure'
    | 'feed-first'
    | 'lime-first'
    | 'limed-potatoes'
    | 'too-acid'
    | 'too-alkaline'
    | 'green-manure-growing'
    | 'green-manure-resting'
    | 'lime-and-manure'
    | 'lime-not-needed'
    | 'ph-unsettled';
  /** 'avoid' and 'caution' as in the rotation check; a 'tip' is an improvement, not a problem. */
  level: 'avoid' | 'caution' | 'tip';
  title: string;
  reasons: Reason[];
  /** What to log to put it right. */
  action?: Amendment['kind'];
  /** The first day it stops applying, if waiting is enough. */
  until?: ISODate;
}

/**
 * How long each effect lasts. Lime with manure loses nitrogen as ammonia; sources put the gap
 * anywhere from one to six months, and three is the middle (docs/research/02 §4). Manured ground
 * is best for roots the year after (RHS, parsnips), and fresh manure needs about six months to rot.
 * Lime brings on scab, so it goes on after the potatoes and not before them
 * (https://www.rhs.org.uk/disease/potato-scabs).
 */
export const LIME_MANURE_GAP_DAYS = 90;
const FRESH_BEFORE_ROOTS_DAYS = 365;
export const MANURE_BEFORE_ROOTS_DAYS = 183;
const FRESH_ROTS_DAYS = 183;
export const LIME_BEFORE_POTATOES_DAYS = 365;
/** RHS: "pH 6.5 is the best all-round", and above it no lime is needed. */
const NEUTRAL_ENOUGH = 6.5;
/** What needs it more acid than this, such as blueberries, does not do in any ordinary bed. */
const ORDINARY_PH = 6;
/** A home test kit is no closer than this, so a smaller miss is not worth a word. */
const PH_ERROR = 0.3;

const about = (a: Amendment): Reason => ({ kind: 'amendment', amendment: a.kind, date: a.date });
const tested = (date: ISODate): Reason => ({ kind: 'amendment', amendment: 'ph-test', date });
const text = (words: string): Reason => ({ kind: 'text', text: words });
const ph = (value: number) => value.toFixed(1);
const misses = (by: number) => Math.round(by * 10) > PH_ERROR * 10;

export const isPotato = (crop: Crop) =>
  crop.family === 'solanaceae' && crop.methods.some((m) => m.id === 'tubers');
export const isRoot = (crop: Crop) => crop.glyph === 'root' || countsAs(crop) === 'umbellifer';
/** Radishes and turnips are out before they go deep. */
const isLongRoot = (crop: Crop) => isRoot(crop) && crop.daysToMaturity[0] >= 60;
const isEatenRaw = (crop: Crop) => crop.glyph === 'salad' || crop.glyph === 'strawberry';
export const wantsLime = (crop: Crop) =>
  crop.limeBefore ?? (countsAs(crop) === 'brassica' && crop.category !== 'green-manure');

/**
 * Why a crop wants manure or compost. Beans make their own nitrogen, and want it for the water that
 * such soil holds (RHS on runner beans).
 */
export const soilLikes = ({ family }: Pick<Crop, 'family'>): string =>
  family === 'fabaceae' ? 'It likes rich soil that holds water' : 'A hungry crop';

/** From this far apart, the ground between the plants needs none of it. */
const FED_BY_PLANT_CM = 90;

/** Courgettes and squashes are fed where each of them goes, and not all over the bed (RHS). */
export const isFedByPlant = ({ glyph, spacing }: Pick<Crop, 'glyph' | 'spacing'>): boolean =>
  glyph === 'cucurbit' && spacing.inRowCm >= FED_BY_PLANT_CM;

/** One hungry crop after another gets little out of it, unless the ground was fed for it. */
export const leavesItHungry = (before: Pick<Crop, 'feed'>, crop: Pick<Crop, 'manure'>): boolean =>
  crop.manure === 'wants' && before.feed !== 'light';

/**
 * Advice for growing a crop in a bed from a date (when it goes in the ground). Most serious first,
 * and empty when the bed is ready for it.
 */
export function conditionRules(
  bed: Pick<Bed, 'id'>,
  amendments: readonly Amendment[],
  crop: Crop,
  date: ISODate,
): ConditionAdvice[] {
  const ledger = ledgerFor(bed.id, amendments, date);
  const advice: ConditionAdvice[] = [];

  // The one that matters most, which need not be the last: rotted manure on top of fresh.
  const manured = ledger
    .filter((a) => a.kind === 'manure')
    .flatMap((a) => manureAdvice(a, ledger, crop, date) ?? [])
    .sort((a, b) => order[a.level] - order[b.level] || b.until.localeCompare(a.until));
  advice.push(...manured.slice(0, 1));

  const green = greenManureOn(ledger, date);
  if (green?.state === 'growing') {
    advice.push({
      rule: 'green-manure-growing',
      level: 'caution',
      title: 'Cut down the green manure first',
      reasons: [
        about(green.sown),
        text('It takes six to eight weeks to rot on the bed, under cardboard'),
      ],
      action: 'green-manure-dug-in',
    });
  }
  if (green?.state === 'resting') {
    advice.push({
      rule: 'green-manure-resting',
      level: 'caution',
      title: 'Let the green manure break down',
      reasons: [
        about(green.ended),
        text(
          `Seeds and young plants struggle in it for about ${plural(restDaysOf(green.ended) / 7, 'week')}`,
        ),
      ],
      until: green.until,
    });
  }

  const reading = phFor(bed.id, amendments, date);
  const limed = latest(ledger, ['lime'], date);
  const limedAgo = limed ? daysBetween(limed.date, date) : Number.POSITIVE_INFINITY;
  if (isPotato(crop) && limed && limedAgo < LIME_BEFORE_POTATOES_DAYS) {
    advice.push({
      rule: 'limed-potatoes',
      level: 'caution',
      title: 'Limed recently',
      reasons: [about(limed), text('Lime can bring on scab in potatoes')],
      until: addDays(limed.date, LIME_BEFORE_POTATOES_DAYS),
    });
  }
  const test = reading && tested(reading.date);
  const found = reading && `pH ${ph(reading.ph)}${reading.elsewhere ? ' in another bed' : ''}`;
  const [low, high] = crop.ph ?? [];
  if (wantsLime(crop)) {
    const needs = Math.min(low ?? NEUTRAL_ENOUGH, NEUTRAL_ENOUGH);
    if (reading && test) {
      if (reading.ph < needs) {
        advice.push({
          rule: 'lime-first',
          level: 'caution',
          title: 'Lime the bed first',
          reasons: [
            test,
            text(`${found}, and it likes ${ph(needs)} or more`),
            ...(countsAs(crop) === 'brassica'
              ? [text('Lime also helps to hold off clubroot')]
              : []),
          ],
          action: 'lime',
        });
      }
    } else if (limedAgo >= PH_LASTS_DAYS) {
      advice.push({
        rule: 'lime-first',
        level: 'tip',
        title: 'Test the soil pH first',
        reasons: [
          text(
            `It likes a pH of ${ph(needs)} or more, and there is no recent test or lime on record`,
          ),
        ],
        action: 'ph-test',
      });
    }
  } else if (reading && test && low !== undefined && misses(low - reading.ph)) {
    advice.push({
      rule: 'too-acid',
      level: 'caution',
      title: 'The soil may be too acid',
      reasons: [test, text(`${found}, and it likes ${ph(low)} or more`)],
      ...(isPotato(crop) ? {} : { action: 'lime' as const }),
    });
  }
  if (reading && test && high !== undefined && misses(reading.ph - high)) {
    advice.push({
      rule: 'too-alkaline',
      level: 'caution',
      title: 'The soil may be too alkaline',
      reasons: [test, text(`${found}, and it likes ${ph(high)} or less`)],
    });
  }

  if (!reading && high !== undefined && high < ORDINARY_PH) {
    advice.push({
      rule: 'too-alkaline',
      level: 'caution',
      title: 'Test the soil pH first',
      reasons: [
        text(`It needs a pH of ${ph(high)} or less, and there is no recent test on record`),
      ],
      action: 'ph-test',
    });
  }

  const fed = ledger.findLast(isOrganic);
  if (crop.manure === 'wants' && !fedOn(bed.id, amendments, date)) {
    // Compost is the safe choice beside lime, which wastes the nitrogen in manure.
    const nearLime = limedAgo < LIME_MANURE_GAP_DAYS || advice.some((a) => a.action === 'lime');
    const what = nearLime ? 'compost' : 'manure or compost';
    advice.push({
      rule: 'feed-first',
      level: 'tip',
      title: isFedByPlant(crop)
        ? `First add a bucketful of ${what} for each plant`
        : `Add ${what} first`,
      reasons: [
        text(
          `${soilLikes(crop)}, and ${
            fed
              ? `the bed was last fed in ${formatMonth(fed.date)}`
              : 'there is no manure or compost on record'
          }`,
        ),
      ],
      action: nearLime ? 'compost' : 'manure',
    });
  }

  return advice.sort((a, b) => order[a.level] - order[b.level]);
}

const order = { avoid: 0, caution: 1, tip: 2 };

/** What one spreading of manure means for a crop that goes in later. */
function manureAdvice(
  manure: Amendment,
  ledger: readonly Amendment[],
  crop: Crop,
  date: ISODate,
): (ConditionAdvice & { until: ISODate }) | null {
  const age = daysBetween(manure.date, date);
  const fresh = isFresh(manure);
  const say = (level: ConditionAdvice['level'], title: string, why: string, days: number) =>
    age < days
      ? {
          rule: 'fresh-manure' as const,
          level,
          title,
          reasons: [about(manure), text(why)],
          until: addDays(manure.date, days),
        }
      : null;

  if (crop.manure === 'avoid-fresh') {
    const why = isRoot(crop)
      ? 'Roots fork in recently manured ground'
      : 'It does better in ground manured for an earlier crop';
    if (fresh) return say('avoid', 'Manured too recently', why, FRESH_BEFORE_ROOTS_DAYS);
    // The RHS allows well-rotted manure on the surface even for carrots; dug in, it forks them.
    const isDugIn = ledger.some((a) => isDigging(a) && a.date >= manure.date);
    if (fresh === false && !isDugIn) return null;
    const soon = say('caution', 'Manured recently', why, MANURE_BEFORE_ROOTS_DAYS);
    if (soon || !isLongRoot(crop)) return soon;
    // The year before is best (https://www.rhs.org.uk/vegetables/parsnips/grow-your-own).
    const unless = isDugIn ? '' : ', unless it was well rotted and stayed on the surface';
    return say(
      'tip',
      'Manured in the last year',
      `Roots can fork within a year of manure${unless}`,
      FRESH_BEFORE_ROOTS_DAYS,
    );
  }
  if (!fresh) return null;
  return isEatenRaw(crop)
    ? say(
        'avoid',
        'Fresh manure on the bed',
        'Not safe under crops that are eaten raw',
        FRESH_ROTS_DAYS,
      )
    : say(
        'caution',
        'Fresh manure on the bed',
        'It can scorch young plants until it has rotted, in about 6 months',
        FRESH_ROTS_DAYS,
      );
}

const isDigging = (a: Amendment) => a.kind === 'dug' || a.kind === 'forked';

/**
 * Advice for doing something to a bed's soil on a date, to show as it is logged or planned.
 * `next` is what is due to grow there.
 */
export function amendmentRules(
  kind: Amendment['kind'],
  bed: Pick<Bed, 'id'>,
  amendments: readonly Amendment[],
  date: ISODate,
  next: readonly Crop[] = [],
): ConditionAdvice[] {
  // Planned lines count too: manure next month is as bad for lime as manure last month.
  const all = ledgerFor(bed.id, amendments, '9999-12-31');
  const near = (kinds: Amendment['kind'][]) =>
    all.findLast(
      (a) => kinds.includes(a.kind) && Math.abs(daysBetween(a.date, date)) < LIME_MANURE_GAP_DAYS,
    );
  const advice: ConditionAdvice[] = [];

  const clash = kind === 'lime' ? near(['manure']) : kind === 'manure' ? near(['lime']) : undefined;
  if (clash) {
    advice.push({
      rule: 'lime-and-manure',
      level: 'caution',
      title: 'Keep lime and manure apart',
      reasons: [
        about(clash),
        text('Together they lose nitrogen to the air. Leave about 3 months between them'),
      ],
      until: addDays(clash.date, LIME_MANURE_GAP_DAYS),
    });
  }

  if (kind === 'lime') {
    const reading = phOn(ledgerFor(bed.id, amendments, date), date);
    if (reading?.reliable && reading.ph >= NEUTRAL_ENOUGH) {
      advice.push({
        rule: 'lime-not-needed',
        level: 'caution',
        title: 'This bed may not need lime',
        reasons: [
          tested(reading.date),
          text(`pH ${ph(reading.ph)}, and ${ph(NEUTRAL_ENOUGH)} is enough for most crops`),
        ],
      });
    }
    if (next.some(isPotato)) {
      advice.push({
        rule: 'limed-potatoes',
        level: 'caution',
        title: 'Potatoes are due here',
        reasons: [text('Lime can bring on scab in potatoes. Lime after them instead')],
      });
    }
  }

  const sensitive = kind === 'manure' ? next.find((c) => c.manure === 'avoid-fresh') : undefined;
  if (sensitive) {
    advice.push({
      rule: 'fresh-manure',
      level: 'caution',
      title: `${sensitive.name} is due here`,
      reasons: [
        text(
          isRoot(sensitive)
            ? 'Roots fork in recently manured ground. Leave well-rotted manure on the surface, or use another bed'
            : 'It does better in ground manured for an earlier crop',
        ),
      ],
    });
  }

  if (kind === 'ph-test') {
    const before = ledgerFor(bed.id, amendments, date);
    const upset = latest(before, upsetsPh, date, PH_SETTLES_DAYS);
    if (upset) {
      advice.push({
        rule: 'ph-unsettled',
        level: 'tip',
        title: 'The reading may mislead',
        reasons: [about(upset), text('A pH test settles about 3 months after feeding or liming')],
        until: addDays(upset.date, PH_SETTLES_DAYS),
      });
    }
  }
  return advice;
}
