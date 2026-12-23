/** What a bed's condition means for a crop, and for the next thing done to the soil. */
import { addDays, daysBetween } from '../dates';
import { formatMonth } from '../reasons/format';
import { countsAs } from '../rotation/groups';
import type { Amendment, Bed, Crop, DateWindow, ISODate, Reason } from '../types';
import {
  GREEN_MANURE_RESTS_DAYS,
  greenManureOn,
  isFresh,
  isOrganic,
  latest,
  ledgerFor,
  PH_SETTLES_DAYS,
  phOn,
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
 * Growers' advice is not to lime for potatoes in the year or two before, because of scab
 * (https://teagasc.ie/?p=5677). How long lime lasts is our own reading: retest after two years.
 */
const LIME_MANURE_GAP_DAYS = 90;
const FRESH_BEFORE_ROOTS_DAYS = 365;
const MANURE_BEFORE_ROOTS_DAYS = 183;
const FRESH_ROTS_DAYS = 183;
const LIME_BEFORE_POTATOES_DAYS = 365;
const LIME_LASTS_DAYS = 730;
const FED_DAYS = 365;
/** RHS: "pH 6.5 is the best all-round", and above it no lime is needed. */
const NEUTRAL_ENOUGH = 6.5;

const about = (a: Amendment): Reason => ({ kind: 'amendment', amendment: a.kind, date: a.date });
const tested = (date: ISODate): Reason => ({ kind: 'amendment', amendment: 'ph-test', date });
const say = (text: string): Reason => ({ kind: 'text', text });
const ph = (value: number) => value.toFixed(1);

const isPotato = (crop: Crop) =>
  crop.family === 'solanaceae' && crop.methods.some((m) => m.id === 'tubers');
const isRoot = (crop: Crop) => crop.glyph === 'root' || countsAs(crop) === 'umbellifer';
const isEatenRaw = (crop: Crop) => crop.glyph === 'salad' || crop.glyph === 'strawberry';
export const wantsLime = (crop: Crop) =>
  crop.limeBefore ?? (countsAs(crop) === 'brassica' && crop.category !== 'green-manure');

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

  const manure = latest(ledger, ['manure'], date);
  if (manure) {
    const age = daysBetween(manure.date, date);
    const fresh = isFresh(manure);
    const dugIn = latest(ledger, ['dug', 'forked'], date);
    // The RHS allows well-rotted manure on the surface even for carrots; dug in, it forks them.
    const onTop = fresh === false && !(dugIn && dugIn.date >= manure.date);
    const add = (level: 'avoid' | 'caution', title: string, why: string, days: number) =>
      advice.push({
        rule: 'fresh-manure',
        level,
        title,
        reasons: [about(manure), say(why)],
        until: addDays(manure.date, days),
      });
    if (crop.manure === 'avoid-fresh') {
      const why = isRoot(crop)
        ? 'Roots fork in recently manured ground'
        : 'It does better in ground manured for an earlier crop';
      if (fresh && age < FRESH_BEFORE_ROOTS_DAYS) {
        add('avoid', 'Manured too recently', why, FRESH_BEFORE_ROOTS_DAYS);
      } else if (!fresh && !onTop && age < MANURE_BEFORE_ROOTS_DAYS) {
        add('caution', 'Manured recently', why, MANURE_BEFORE_ROOTS_DAYS);
      }
    } else if (fresh && age < FRESH_ROTS_DAYS) {
      if (isEatenRaw(crop)) {
        add(
          'avoid',
          'Fresh manure on the bed',
          'Not safe under crops that are eaten raw',
          FRESH_ROTS_DAYS,
        );
      } else {
        add(
          'caution',
          'Fresh manure on the bed',
          'It can scorch young plants until it has rotted, in about 6 months',
          FRESH_ROTS_DAYS,
        );
      }
    }
  }

  const green = greenManureOn(ledger, date);
  if (green?.state === 'growing') {
    advice.push({
      rule: 'green-manure-growing',
      level: 'caution',
      title: 'Dig in the green manure first',
      reasons: [about(green.sown), say('It needs about a month to break down before sowing')],
      action: 'green-manure-dug-in',
    });
  }
  if (green?.state === 'resting') {
    advice.push({
      rule: 'green-manure-resting',
      level: 'caution',
      title: 'Let the green manure break down',
      reasons: [about(green.dugIn), say('Seeds and young plants struggle in it for about a month')],
      until: green.until,
    });
  }

  const lastReading = phOn(ledger, date);
  const reading = lastReading?.reliable ? lastReading : null;
  const limed = latest(ledger, ['lime'], date);
  const limedAgo = limed ? daysBetween(limed.date, date) : Number.POSITIVE_INFINITY;
  if (isPotato(crop) && limed && limedAgo < LIME_BEFORE_POTATOES_DAYS) {
    advice.push({
      rule: 'limed-potatoes',
      level: 'caution',
      title: 'Limed recently',
      reasons: [about(limed), say('Lime can bring on scab in potatoes')],
      until: addDays(limed.date, LIME_BEFORE_POTATOES_DAYS),
    });
  }
  const test = reading && tested(reading.date);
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
            say(`pH ${ph(reading.ph)}, and it likes ${ph(needs)} or more`),
            ...(countsAs(crop) === 'brassica' ? [say('Lime also helps to hold off clubroot')] : []),
          ],
          action: 'lime',
        });
      }
    } else if (limedAgo >= LIME_LASTS_DAYS) {
      advice.push({
        rule: 'lime-first',
        level: 'tip',
        title: 'Test the soil pH first',
        reasons: [
          say(
            `It likes a pH of ${ph(needs)} or more, and there is no recent test or lime on record`,
          ),
        ],
        action: 'ph-test',
      });
    }
  } else if (reading && test && low !== undefined && reading.ph < low) {
    advice.push({
      rule: 'too-acid',
      level: 'caution',
      title: 'The soil may be too acid',
      reasons: [test, say(`pH ${ph(reading.ph)}, and it likes ${ph(low)} or more`)],
      ...(isPotato(crop) ? {} : { action: 'lime' as const }),
    });
  }
  if (reading && test && high !== undefined && reading.ph > high) {
    advice.push({
      rule: 'too-alkaline',
      level: 'caution',
      title: 'The soil may be too alkaline',
      reasons: [test, say(`pH ${ph(reading.ph)}, and it likes ${ph(high)} or less`)],
    });
  }

  const fed = ledger.findLast(isOrganic);
  if (crop.manure === 'wants' && !(fed && daysBetween(fed.date, date) < FED_DAYS)) {
    // Compost is the safe choice beside lime, which wastes the nitrogen in manure.
    const nearLime = limedAgo < LIME_MANURE_GAP_DAYS || advice.some((a) => a.action === 'lime');
    advice.push({
      rule: 'feed-first',
      level: 'tip',
      title: nearLime ? 'Add compost first' : 'Add manure or compost first',
      reasons: [
        say(
          fed
            ? `A hungry crop, and the bed was last fed in ${formatMonth(fed.date)}`
            : 'A hungry crop, and there is no manure or compost on record',
        ),
      ],
      action: nearLime ? 'compost' : 'manure',
    });
  }

  const order = { avoid: 0, caution: 1, tip: 2 };
  return advice.sort((a, b) => order[a.level] - order[b.level]);
}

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
        say('Together they lose nitrogen to the air. Leave about 3 months between them'),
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
          say(`pH ${ph(reading.ph)}, and ${ph(NEUTRAL_ENOUGH)} is enough for most crops`),
        ],
      });
    }
    if (next.some(isPotato)) {
      advice.push({
        rule: 'limed-potatoes',
        level: 'caution',
        title: 'Potatoes are due here',
        reasons: [say('Lime can bring on scab in potatoes. Lime after them instead')],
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
        say(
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
        reasons: [about(upset), say('A pH test settles about 3 months after feeding or liming')],
        until: addDays(upset.date, PH_SETTLES_DAYS),
      });
    }
  }
  return advice;
}

/** When to dig in a green manure so that the ground is ready on a date. */
export const digInWindow = (ready: ISODate): DateWindow => ({
  from: addDays(ready, -GREEN_MANURE_RESTS_DAYS - 14),
  to: addDays(ready, -GREEN_MANURE_RESTS_DAYS),
});
