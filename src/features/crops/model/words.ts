/** What a crop needs, in plain sentences. For dates see `ways.ts`. */
import { formatRange } from '@/domain/reasons';
import { countsAs, cropsOf, rotationGroups, rotationRules } from '@/domain/rotation';
import { cropNoun, firstStage, harvestWords, isTransplanted } from '@/domain/schedule';
import type { Crop, CropMethod, MonthDay, RotationGroup, StageKey, Variety } from '@/domain/types';
import { formatLength, type LengthUnit, plural } from '@/ui/format';
import { yearlyWindow } from './months';

/** What to know in a few words, and what goes with it. */
export interface Fact {
  title: string;
  detail: string;
}

export const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
/** The same the other way round, to go on in the middle of a sentence. */
export const small = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

/** 'garlic, broad beans or leeks'. A comma sets apart what has an 'and' of its own. */
export function listOf(words: readonly string[], joint: 'and' | 'or'): string {
  const last = words.at(-1) ?? '';
  if (words.length < 2) return last;
  const comma = words.some((word) => word.includes(' and ')) ? ',' : '';
  return `${words.slice(0, -1).join(', ')}${comma} ${joint} ${last}`;
}

const anyOf = (words: readonly string[]) => listOf(words, 'or');

const sentences = (...parts: (string | number | false | undefined)[]) =>
  parts.filter(Boolean).join(' ');

const cmWords = (cm: number) => `${Math.round(cm * 10) / 10} cm`;

/** '2.5 cm', '30 cm', '1.2 m', or in feet and inches. */
function gap(cm: number, unit: LengthUnit): string {
  if (unit === 'ft' && cm >= 5) return formatLength(cm, 'ft');
  return cm < 100 ? cmWords(cm) : formatLength(cm, 'm');
}

/** 'about 3 days', 'about a week', 'about 9 weeks', 'about 5 months' */
export function spell(days: number): string {
  if (days >= 90) return `about ${plural(Math.round(days / 30.4), 'month')}`;
  if (days < 14 && days !== 7) return `about ${plural(days, 'day')}`;
  const weeks = Math.round(days / 7);
  return weeks === 1 ? 'about a week' : `about ${weeks} weeks`;
}

/** Whether a sentence says 'they' of a crop: leeks and peas, but not garlic or asparagus. */
export const isMany = (crop: Crop) =>
  crop.category === 'flower' || /(?<!asparagu)s$/.test(cropNoun(crop));

// ── What it needs ────────────────────────────────────────────────────────────

export function roomFact({ spacing, height, category }: Crop, unit: LengthUnit): Fact {
  const { inRowCm, betweenRowCm, blockCm } = spacing;
  const [inRow, between] = [gap(inRowCm, unit), gap(betweenRowCm, unit)];
  const isScattered = category === 'green-manure';
  const title = isScattered
    ? `Scattered, or in rows ${between} apart`
    : inRow === between
      ? `${inRow} apart each way`
      : `${inRow} apart, with ${between} between rows`;
  const tall = `Grows about ${gap(height.cm, unit)} tall`;
  return {
    title,
    detail: sentences(
      blockCm !== undefined && blockCm !== inRowCm && `In a block, ${gap(blockCm, unit)} each way.`,
      height.needsSupport ? `${tall} and needs support.` : `${tall}.`,
    ),
  };
}

const THIRST: Record<Crop['water']['need'], string> = {
  low: 'Needs little water',
  medium: 'Needs some water',
  high: 'Needs plenty of water',
};

export function waterFact({ water }: Crop): Fact {
  const { need, criticalStages } = water;
  return {
    title: THIRST[need],
    detail: criticalStages.length > 0 ? `Key times: ${criticalStages.join(', and ')}.` : '',
  };
}

const MANURE: Record<Crop['manure'], string> = {
  wants: 'Likes manured ground',
  ok: 'Fine in manured ground',
  'avoid-fresh': 'Not in freshly manured ground',
};
const HUNGER: Record<Crop['feed'], string> = {
  heavy: 'It is a hungry crop.',
  moderate: 'It needs some feeding.',
  light: 'It needs little feeding.',
};

export function soilFact({ manure, feed, ph, limeBefore }: Crop): Fact {
  const range = ph && `Best at a pH of ${ph[0]} to ${ph[1]}`;
  return {
    title: MANURE[manure],
    detail: sentences(
      HUNGER[feed],
      range && (limeBefore ? `${range}, so lime acid soil the winter before.` : `${range}.`),
    ),
  };
}

const FROST: Record<Crop['hardiness'], string> = {
  hardy: 'Frost does it no harm.',
  'half-hardy': 'A light frost checks it, and a hard one kills it.',
  tender: 'Frost kills it.',
};

export const placeFact = ({ sun, hardiness }: Crop): Fact => ({
  title: sun === 'full' ? 'Full sun' : 'Sun, or some shade',
  detail: FROST[hardiness],
});

// ── Starting ─────────────────────────────────────────────────────────────────

/** How to go about a way of growing: 'Sow 2 cm deep. Seedlings show in 7 to 14 days.' */
export function howWords(method: CropMethod): string {
  const { depthCm, germinationDays, minSoilTempC, weeksToTransplant, hardenOffDays } = method;
  const stage = firstStage(method);
  const isSown = stage !== 'plantOut';
  const depth = depthCm && (depthCm < 1 ? 'just under the surface' : `${cmWords(depthCm)} deep`);
  // Indoors, how warm the soil outside is only matters once they are planted out.
  const warmth = stage !== 'sowIndoors' && minSoilTempC;
  const age = isTransplanted(method) && weeksToTransplant && spell(weeksToTransplant * 7);
  const lead = hardenOffDays ? `, after ${spell(hardenOffDays)} of hardening off` : '';
  return sentences(
    depth && `${isSown ? 'Sow' : 'Plant'} ${depth}.`,
    warmth && `Wait until the soil is at least ${warmth} °C.`,
    germinationDays &&
      `${isSown ? 'Seedlings' : 'Shoots'} show in ${germinationDays.join(' to ')} days.`,
    age && `Ready to plant out at ${age} old${lead}.`,
  );
}

/** 'For a steady supply, sow a little every 2 weeks, up to 6 times.' */
export function successionWords({ succession }: Crop): string {
  if (!succession) return '';
  const every = everyWords(succession.intervalDays);
  return `For a steady supply, sow a little ${every}, up to ${succession.maxSowings} times.`;
}

/** 'every 3 days', 'every week', 'every 2 weeks' */
export function everyWords(days: number): string {
  if (days % 7 !== 0) return `every ${plural(days, 'day')}`;
  return days === 7 ? 'every week' : `every ${days / 7} weeks`;
}

// ── Picking ──────────────────────────────────────────────────────────────────

const ENDS: Record<Exclude<NonNullable<Crop['harvest']['endsWith']>[number], 'bolting'>, string> = {
  frost: 'frost',
  blight: 'blight',
  heat: 'hot weather',
  mildew: 'mildew',
};

/** How the crop is had over time: 'Pick them every 3 days for about 9 weeks, or until frost comes.' */
export function pickingWords(crop: Crop): string {
  const { style, durationDays, pickEveryDays, keepsDays, endsWith = [] } = crop.harvest;
  const verb = harvestWords(crop).verb;
  const job = verb.toLowerCase();
  const [they, them, s] = isMany(crop) ? ['they', 'them', ''] : ['it', 'it', 's'];
  const long = spell(durationDays);
  const every = pickEveryDays ? ` ${everyWords(pickEveryDays)}` : '';

  const comes = endsWith.flatMap((cause) => (cause === 'bolting' ? [] : ENDS[cause]));
  const end = [
    ...(endsWith.includes('bolting') ? [`${they} run${s} to seed`] : []),
    ...(comes.length > 0 ? [`${anyOf(comes)} comes`] : []),
  ].join(' or ');
  const until = end && `, or until ${end}`;
  // How long each one stays good says more than how long the whole row takes to come ready.
  const soon = `within ${spell(keepsDays ?? durationDays)}${end && `, before ${end}`}`;

  if (crop.category === 'green-manure') return `Then dig it in ${soon}.`;
  return {
    once: `Once ready, ${job} ${them} ${soon}.`,
    store: `Once ready, ${job} ${them} ${soon}, and store what is sound.`,
    stand: `${capital(they)} stand${s} in the ground for ${long}${until}, so ${job} what you need.`,
    'pick-over': `${verb} ${them}${every} for ${long}${until}.`,
    'cut-and-come-again': `${verb} some${every} for ${long}${until}. ${capital(they)} grow${s} back.`,
  }[style];
}

/** 'The first crop comes about 2 years after planting.' Nothing for what crops in its first year. */
export function firstCropWords({ perennial }: Crop): string {
  const years = Math.round(perennial?.yearsToFirstHarvest ?? 0);
  return years < 1 ? '' : `The first crop comes about ${plural(years, 'year')} after planting.`;
}

type Milestone = NonNullable<Crop['milestones']>[number];

/** How near the first crop is: 'First flowers open' and 'Picking starts 5 to 7 weeks later.' */
export function milestoneFact(
  { label, daysToFirstHarvest: [soonest, latest], note }: Milestone,
  crop: Crop,
): Fact {
  const doing = capital(harvestWords(crop).doing);
  return {
    title: label,
    detail: sentences(
      latest > 0 && `${doing} starts ${rangeWords(soonest, latest)} later.`,
      note && asSentence(note),
    ),
  };
}

const asSentence = (text: string) => (/[.!?]$/.test(text) ? text : `${text}.`);

/** '5 to 12 days', 'about 3 weeks', '5 to 7 weeks', '2 to 3 months' */
function rangeWords(from: number, to: number): string {
  if (to <= 14) return from === to ? spell(to) : `${from} to ${to} days`;
  const [size, name] = to < 90 ? [7, 'week'] : [30.4, 'month'];
  const [first, last] = [Math.round(from / size), Math.round(to / size)];
  if (first === last || first === 0) return `about ${plural(last, name)}`;
  return `${first} to ${last} ${name}s`;
}

// ── Jobs ─────────────────────────────────────────────────────────────────────

/** Everything to do between starting a crop and picking it, or through the year. */
export function jobsOf(crop: Crop): Fact[] {
  const yearly = crop.perennial?.yearlyCare ?? [];
  return [
    ...crop.protection.map(coverFact),
    ...crop.care.map((job) => ({
      title: job.name,
      detail: sentences(`${careWhen(job, crop)}.`, job.note && asSentence(job.note)),
    })),
    ...yearly.map(({ name, window, note }) => ({
      title: name,
      detail: sentences(`${capital(seasonWords(window))}.`, note && asSentence(note)),
    })),
  ];
}

type Care = Crop['care'][number];

/** When a job comes round: 'About 5 weeks after planting out', 'As picking starts'. */
export function careWhen({ afterStage, offsetDays }: Care, crop: Crop): string {
  const { doing } = harvestWords(crop);
  const isMoved = crop.methods.some(isTransplanted);
  const event = {
    sowIndoors: 'sowing',
    sowDirect: 'sowing',
    prickOut: 'pricking out',
    hardenOff: 'hardening off',
    plantOut: isMoved ? 'planting out' : 'planting',
    firstHarvest: `${doing} starts`,
    lastHarvest: `${doing} ends`,
    clear: 'clearing the ground',
  }[afterStage];
  if (offsetDays === 0) return `${afterStage.endsWith('Harvest') ? 'As' : 'When'} ${event}`;
  const time = spell(Math.abs(offsetDays));
  return `${capital(time)} ${offsetDays < 0 ? 'before' : 'after'} ${event}`;
}

const COVERS: Record<Crop['protection'][number]['type'], string> = {
  fleece: 'Fleece',
  mesh: 'Fine mesh',
  netting: 'Netting',
  collar: 'Collars round the stems',
  cloche: 'Cloches',
};

const FROM: Partial<Record<StageKey, string>> = {
  sowDirect: 'From sowing',
  plantOut: 'From planting',
  firstHarvest: 'While it crops',
};

export const coverFact = ({ type, why, fromStage }: Crop['protection'][number]): Fact => ({
  title: COVERS[type],
  detail: sentences(fromStage && FROM[fromStage] && `${FROM[fromStage]}.`, `${why}.`),
});

// ── Varieties ────────────────────────────────────────────────────────────────

/** What sets a variety apart: 'Early, F1. Pick early to late Aug. RHS award.' */
export function varietyWords({ type, harvestDates, agm }: Variety, crop: Crop): string {
  const verb = harvestWords(crop).verb;
  return sentences(
    type && asSentence(type),
    harvestDates && `${verb} ${seasonWords(harvestDates)}.`,
    agm && 'RHS award.',
  );
}

/** 'Resists clubroot and late blight.' */
export function resistWords(
  { resistances = [] }: Variety,
  nameOf: (problemId: string) => string | undefined,
): string {
  const names = resistances.flatMap((id) => {
    const name = nameOf(id);
    return name ? [small(name)] : [];
  });
  return names.length > 0 ? `Resists ${listOf(names, 'and')}.` : '';
}

/** Dates that come round every year: 'mid Aug to late Sep' */
export const seasonWords = (dates: readonly [MonthDay, MonthDay]): string =>
  formatRange(yearlyWindow(dates, 2026), { about: true });

/** 'Its seed keeps for about 2 to 3 years.' */
export const seedLifeWords = ([short, typical]: readonly [number, number]): string =>
  `Its seed keeps for about ${short === typical ? plural(typical, 'year') : `${short} to ${typical} years`}.`;

// ── Rotation ─────────────────────────────────────────────────────────────────

/** What follows what, for a crop that moves round the plot. */
export function rotationWords(crop: Crop, cropOf: (id: string) => Crop | undefined): string[] {
  const nounsOf = (ids: readonly string[]) =>
    anyOf(
      ids.flatMap((id) => {
        const known = cropOf(id);
        return known ? cropNoun(known) : isGroup(id) ? cropsOf(id) : [];
      }),
    );
  const rule = rotationRules[countsAs(crop)];
  const [after, before] = [nounsOf(crop.goodAfter), nounsOf(crop.goodBefore)];
  return [
    rule &&
      `Wait ${plural(rule.minGapYears, 'year')} before growing ${cropsOf(countsAs(crop))} in the same ground again.`,
    after && `It does well after ${after}.`,
    before && `Follow with ${before}.`,
  ].flatMap((line) => line || []);
}

const isGroup = (id: string): id is RotationGroup => Object.hasOwn(rotationGroups, id);
