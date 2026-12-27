/** How well a crop does in a bed at a time, as points with the reason for each. */
import { conditionRules, fedOn } from '../condition';
import { lackOfSun, sunLevel } from '../influences';
import { capital, describeReason } from '../reasons';
import {
  countsAs,
  cropsOf,
  REPEATED,
  rotationCheck,
  rotationRules,
  rotationTitle,
} from '../rotation';
import { withVariety } from '../schedule';
import type { Crop, ISODate, Reason } from '../types';
import { cut, isWhole, type Part } from './parts';
import type { Site } from './sites';
import type { Chance, Wanted } from './timing';
import { WEIGHTS } from './weights';

/** Something that speaks against a place, with what to call it: 'Little sun', 'Thirsty roots'. */
export interface Con {
  /** 'avoid' is never proposed. It is only there when the owner puts a crop in such a bed. */
  level: 'avoid' | 'caution';
  title: string;
  reasons: readonly Reason[];
}

/** What counts for a place or against it, and what there is to say about that, if anything. */
export interface Term {
  points: number;
  pro?: Reason;
  con?: Con;
  /** A small thing against it, which is said but is no warning. */
  note?: Reason;
}

export const isAvoided = (terms: readonly Term[]): boolean =>
  terms.some(({ con }) => con?.level === 'avoid');

export const sumOf = (terms: readonly Term[]): number =>
  terms.reduce((sum, { points }) => sum + points, 0);

/** What does not depend on when it goes in. */
export function placeTerms({ crop: plain, variety }: Wanted, site: Site): Term[] {
  const crop = withVariety(plain, variety);
  return [...waterTerms(crop, site), ...sunTerms(crop, site), ...heightTerms(crop, site)];
}

/** What goes by when it goes in, and by the part of the bed. */
export function timeTerms(
  { crop, variety }: Wanted,
  site: Site,
  { part, chance, season }: { part: Part; chance: Chance; season: number },
): Term[] {
  const { from, until, late, holdDays, overdueDays, lost } = chance;
  const check = rotationCheck(
    {
      crop,
      year: season,
      from,
      to: until,
      ...(!isWhole(part) && { region: cut(site.ground, part) }),
      ...(variety && { variety }),
    },
    site.history,
    site.diseases,
  );
  return [
    { points: -WEIGHTS.late * late ** 2 },
    { points: (-WEIGHTS.overdueWeek * overdueDays) / 7 },
    { points: -WEIGHTS.lost * lost },
    { points: (-WEIGHTS.heldWeek * holdDays) / 7 },
    ...rotationTerms(crop, check, site.since),
    ...soilTerms(crop, site, from),
  ];
}

/** Roots that take less of the water than this together are not worth a warning. */
const THIRSTY_PCT = 20;
/** And one that takes less than this by itself does not get a mention. */
const SIP_PCT = 5;
/** Among the nearest beds to water, from 0 for the nearest to 1 for the furthest. */
const NEAR = 0.25;

function waterTerms({ water: { need } }: Crop, { thirstPct, drinkers, water }: Site): Term[] {
  const points = (-WEIGHTS.thirst[need] * thirstPct) / 10;
  const reasons = drinkers
    .filter(({ pct }) => pct >= SIP_PCT)
    .map(
      ({ kind, id, pct: sharePct }): Reason =>
        kind === 'tree' ? { kind, treeId: id, sharePct } : { kind, areaId: id, sharePct },
    );
  const con: Con = { level: 'caution', title: 'Thirsty roots', reasons };
  const terms: Term[] = [{ points, ...(thirstPct >= THIRSTY_PCT && { con }) }];
  if (need === 'high' && water) {
    const { far, structureId } = water;
    const pro: Reason = { kind: 'near-water', structureId };
    terms.push({ points: -WEIGHTS.farFromWater * far, ...(far < NEAR && { pro }) });
  }
  return terms;
}

function sunTerms({ sun: need }: Crop, { sunHours: hours }: Site): Term[] {
  const sun = sunLevel(hours);
  const reason: Reason = { kind: 'sun', hours, need };
  const lack = lackOfSun(need, hours);
  if (lack) {
    const points = sun === 'shade' ? WEIGHTS.shade[need] : WEIGHTS.partShade;
    return [{ points: -points, con: { level: 'caution', title: lack, reasons: [reason] } }];
  }
  if (need === 'part') return sun === 'part' ? [{ points: WEIGHTS.likesShade, pro: reason }] : [];
  return [{ points: 0, pro: reason }];
}

/** From here on a crop stands over its neighbours. */
const TALL_CM = 150;
/** Less of the beds behind it than this in its shadow is nothing to speak of. */
const LEAST_SHADE = 0.1;

function heightTerms({ height }: Crop, { bed, shades }: Site): Term[] {
  if (height.cm < TALL_CM) return [];
  const terms: Term[] = [];
  const say = (effect: 'clear' | 'shades' | 'windy'): Reason => ({ kind: 'tall-crop', effect });
  if (bed.exposure === 'exposed') {
    const con: Con = { level: 'caution', title: 'Windy', reasons: [say('windy')] };
    terms.push({ points: -WEIGHTS.windy, con });
  }
  if (shades < LEAST_SHADE) terms.push({ points: 0, pro: say('clear') });
  else terms.push({ points: -WEIGHTS.shadesOthers * shades, note: say('shades') });
  return terms;
}

/** What the rotation rules say, also when a part of the bed comes after another one in a season. */
export function rotationTerms(
  crop: Crop,
  { level, reasons, lastYear, hasCompany, season, note, repeat }: ReturnType<typeof rotationCheck>,
  since: number | null,
): Term[] {
  if (level !== 'ok') {
    const title = rotationTitle(reasons);
    const disease = level === 'avoid' ? WEIGHTS.diseaseAvoid : WEIGHTS.diseaseCaution;
    const points = -WEIGHTS.repeat * repeat - (title === REPEATED ? 0 : disease);
    return [{ points, con: { level, title, reasons } }];
  }
  if (note) {
    return note.map((said, i) => ({ points: i === 0 ? -WEIGHTS.repeat * repeat : 0, note: said }));
  }
  // Beans that are growing there now are no reason to say that the bed has had none.
  if (hasCompany) return [];
  const [pro] = reasons;
  if (pro) return [{ points: WEIGHTS.rotationClear, pro }];
  if (since === null) return [{ points: -WEIGHTS.noHistory, note: { kind: 'no-history' } }];
  // Peppers and aubergines go anywhere, although they are of the potato family.
  if (Object.hasOwn(rotationRules, crop.family) && !rotationRules[countsAs(crop)]) return [];
  const group = kinOf(crop);
  if (lastYear === null) {
    return [{ points: WEIGHTS.rotationClear, pro: { kind: 'rotation-clear', group, since } }];
  }
  // It needs no gap, but a change does it good all the same.
  if (lastYear < season - 1) {
    const pro: Reason = { kind: 'rotation', group, lastYear, minGapYears: 1 };
    return [{ points: WEIGHTS.rotationClear, pro }];
  }
  const text = `${capital(cropsOf(group))} grew here in ${lastYear} too. It can go in, though a change of bed is a little better`;
  return [{ points: -WEIGHTS.againNextYear, note: { kind: 'text', text } }];
}

/** What has not been in the bed: its place in the rotation, or its family if that says more. */
function kinOf(crop: Crop): string {
  const group = countsAs(crop);
  const isLoose = group === 'flexible' || group === 'perennial';
  return isLoose && crop.family !== 'other' ? crop.family : group;
}

const SOWN = 'green-manure-sown';

function soilTerms(crop: Crop, { bed, ledger }: Site, from: ISODate): Term[] {
  // One that was added as a planting has its own ground, and nothing goes in there before it is out.
  // The lines of the ledger that come from plantings have the kind in their id.
  const isLogged = ledger.some(({ kind, id }) => kind === SOWN && !id.endsWith(`:${SOWN}`));
  const terms = conditionRules(bed, ledger, crop, from).flatMap(
    ({ rule, level, title, reasons }): Term[] => {
      if (rule === 'green-manure-growing' && !isLogged) return [];
      if (level !== 'tip')
        return [{ points: -WEIGHTS.soilCaution, con: { level, title, reasons } }];
      // A tip says what to do in its title, and why in the last of its reasons.
      const why = reasons.at(-1) as Reason;
      if (rule === 'fresh-manure') return [{ points: -WEIGHTS.manuredForRoots, note: why }];
      if (rule !== 'feed-first') return [];
      const text = `${title}. ${describeReason(why)}`;
      return [{ points: -WEIGHTS.unfed[crop.feed], note: { kind: 'text', text } }];
    },
  );
  const fed = fedOn(bed.id, ledger, from);
  if (!fed) return terms;
  if (crop.manure === 'wants') {
    const pro: Reason = { kind: 'amendment', amendment: fed.kind, date: fed.date };
    return [...terms, { points: WEIGHTS.fed[crop.feed], pro }];
  }
  return crop.feed === 'light' ? [...terms, { points: -WEIGHTS.wasted }] : terms;
}
