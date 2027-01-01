/** What Today says about the day, its jobs and the frost. */
import { addDays, daysBetween, monthOf, yearOf } from '../dates';
import { learnedWords } from '../frost';
import {
  describeReasons,
  formatAbout,
  formatDay,
  formatRange,
  formatRelative,
  plural,
} from '../reasons';
import { cropNoun, lastPickedOf } from '../schedule';
import type { ISODate, Plot, Structure, Task, WateringEvent } from '../types';
import { aboutLitres, fromButt, unitsFor, wateringWords } from '../water';
import type { Agenda, Job } from './agenda';
import { ANY_TIME_DAYS } from './custom';
import type { FrostShift } from './frost-shift';
import type { FrostWatch, PlantAtRisk } from './frost-watch';
import { joined, nameList, type PlotNames, titleWith, treeWords } from './names';

/** More beds than this are counted and not named. */
const NAMED_BEDS = 6;

const unique = <T>(values: readonly T[]): T[] => [...new Set(values)];
const known = (names: readonly (string | undefined)[]): string[] =>
  names.filter((name) => name !== undefined);
const upperFirst = (words: string) => words.charAt(0).toUpperCase() + words.slice(1);

/** A title in the middle of a sentence. It starts with a verb. An abbreviation keeps its capitals. */
export const midSentence = (title: string): string =>
  /^\p{Lu}\p{Ll}/u.test(title) ? title.charAt(0).toLowerCase() + title.slice(1) : title;

/** 'Sow broad beans', or 'Cover 6 beds for the winter' for a job in several beds. */
export function jobTitle({ tasks: [first, ...others] }: Job, names: PlotNames): string {
  return others.length === 0 || first.kind !== 'condition'
    ? first.title
    : titleWith(plural(others.length + 1, 'bed'), first, names);
}

/** What stands under a title: 'Carrots in Bed 5, by Sat 20 Jun. To about 5 cm apart.' */
export interface RowWords {
  /** 'Beds 2 and 3', 'Tomatoes in Bed 4'. Empty when the title has said it, or nobody knows. */
  where: string;
  /** 'by Sun 31 Jan', 'due 3 days ago', 'from tomorrow'. */
  when: string;
  /** One sentence with its full stop, or nothing. */
  why: string;
}

export function jobWords(job: Job, today: ISODate, names: PlotNames): RowWords {
  return { where: whereWords(job, names), when: whenWords(job, today), why: whyWords(job, today) };
}

function whenWords(job: Job, today: ISODate): string {
  const {
    tasks: [first],
    window: { from, to },
    lastChance,
  } = job;
  if (lastChance && lastChance < today) return `the last good day was ${formatDay(lastChance)}`;
  if (lastChance) return `last chance, by ${dayOrToday(lastChance, today)}`;
  if (first.kind === 'wait' && from <= today) return 'not yet';
  if (from > today) return fromWords(first, from, today);
  const left = daysBetween(today, to);
  // In weeks after a while, because by then a day more or less is no matter.
  if (left <= -14) return `due ${plural(Math.round(-left / 7), 'week')} ago`;
  if (left < 0) return `due ${formatRelative(to, today)}`;
  if (left >= ANY_TIME_DAYS) return 'any time';
  return left === 0 ? 'today' : `by ${left === 1 ? 'tomorrow' : formatDay(to)}`;
}

const dayOrToday = (day: ISODate, today: ISODate): string =>
  day === today ? 'today' : dayAhead(day, today);

/** Beyond this, the part of the month is as exact as it needs to be. */
const NEAR_DAYS = 14;
/** Beyond this, a day could be taken for that of another year. */
const SAME_YEAR_DAYS = 300;

/** 'tomorrow', 'Sat 20 Jun', and 'Sat 20 Jun 2028' for one that is most of a year away. */
export function dayAhead(day: ISODate, today: ISODate): string {
  const days = daysBetween(today, day);
  if (days === 1) return 'tomorrow';
  return days > SAME_YEAR_DAYS ? `${formatDay(day)} ${yearOf(day)}` : formatDay(day);
}

/**
 * 'from tomorrow', 'from about Sat 20 Jun' for a crop, and 'from late Oct' when that is far off. A
 * job of the user's own goes by the very day they gave it: 'by Sat 20 Jun'.
 */
function fromWords({ kind, window: { to } }: Task, from: ISODate, today: ISODate): string {
  if (kind === 'custom' && from === to) return `by ${dayAhead(from, today)}`;
  if (kind === 'custom') return `from ${dayAhead(from, today)}`;
  const days = daysBetween(today, from);
  if (days > NEAR_DAYS) return `from ${formatAbout(from)}`;
  return `from ${kind === 'harvest' && days > 1 ? 'about ' : ''}${dayAhead(from, today)}`;
}

/** One tree is told from another of its name. Several of a name are counted. */
const treeList = (ids: readonly string[], names: PlotNames): string => {
  const [first, ...others] = ids;
  if (first && others.length === 0) return treeWords(first, names) ?? '';
  return nameList(known(ids.map(names.tree)));
};

function whereWords({ tasks }: Job, names: PlotNames): string {
  const [first] = tasks;
  const trees = unique(tasks.map((task) => task.treeId)).filter((id) => id !== undefined);
  if (trees.length > 0) return treeList(trees, names);

  const beds = unique(tasks.map((task) => task.bedId)).filter((id) => id !== undefined);
  const bedNames = known(beds.map(names.bed));
  // The title of a job for the soil has the name or the number of the beds in it.
  if (first.kind === 'condition' && (beds.length === 1 || beds.length > NAMED_BEDS)) return '';
  const inBeds = bedNames.length > NAMED_BEDS ? plural(bedNames.length, 'bed') : nameList(bedNames);
  // What is sown on a windowsill is not in its bed yet.
  const link = first.kind === 'sow-indoors' ? 'for' : 'in';
  const only = inBeds && first.kind === 'sow-indoors' ? `For ${inBeds}` : inBeds;
  const crop = names.crop(first);
  if (!crop || first.kind === 'condition') return only;
  // 'Net the strawberries' and 'Strawberry bed' have both said which crop it is.
  const noun = cropNoun(crop);
  const said = `${first.title} ${inBeds}`.toLowerCase();
  if ([noun, crop.name].some((name) => said.includes(name.toLowerCase()))) return only;
  return upperFirst([noun, inBeds].filter(Boolean).join(` ${link} `));
}

/** The jobs of one place, under its name. */
export interface PlaceJobs {
  /** 'Bed 2', 'Beds 1 and 3', 'Apple tree', 'Indoors', or 'Elsewhere' for what is not tied to any. */
  place: string;
  jobs: Job[];
}

const placeOf = ({ tasks }: Job, names: PlotNames): string => {
  // What is sown on a windowsill is not in its bed yet.
  if (tasks[0].kind === 'sow-indoors') return 'Indoors';
  const trees = known(unique(tasks.map(({ treeId }) => treeId)));
  if (trees.length > 0) return treeList(trees, names);
  const beds = known(unique(tasks.map(({ bedId }) => bedId && names.bed(bedId))));
  if (beds.length === 0) return 'Elsewhere';
  return beds.length > NAMED_BEDS ? plural(beds.length, 'bed') : nameList(beds);
};

/**
 * What is to be done in the same bed stands together, so that nobody walks to and fro. The places
 * come in the order of the first job of each, which is that of how pressing they are.
 */
export function byPlace(jobs: readonly Job[], names: PlotNames): PlaceJobs[] {
  const places = new Map<string, Job[]>();
  for (const job of jobs) {
    const place = placeOf(job, names);
    places.set(place, [...(places.get(place) ?? []), job]);
  }
  return [...places].map(([place, jobs]) => ({ place, jobs }));
}

/** Under a title that stands under its place: 'Carrots, by Sat 20 Jun.' Why is a tap away. */
export function shortWords(job: Job, today: ISODate, names: PlotNames): string {
  const [first] = job.tasks;
  if (first.kind === 'sow-indoors') {
    // Which bed it is for is not in the heading.
    const parts = [whereWords(job, names), whenWords(job, today)].filter(Boolean);
    return `${upperFirst(parts.join(', '))}.`;
  }
  const crop = first.kind === 'condition' ? undefined : names.crop(first);
  // 'Strawberry bed' says which crop it is as well as a title does.
  const said = `${first.title} ${placeOf(job, names)}`.toLowerCase();
  const isSaid = crop && [cropNoun(crop), crop.name].some((n) => said.includes(n.toLowerCase()));
  const when = whenWords(job, today);
  const words = `${upperFirst(crop && !isSaid ? `${cropNoun(crop)}, ${when}` : when)}.`;
  // What cannot be done yet says at once what it waits for.
  return first.kind === 'wait' ? `${words} ${whyWords(job, today)}` : words;
}

/** The first thing there is to say for it. The rest is a tap away. */
function whyWords({ tasks: [first], window: { from } }: Job, today: ISODate): string {
  const [reason] = first.reasons;
  if (!reason && first.kind === 'custom') return '';
  if (!reason && first.kind === 'clear') {
    return from > today ? 'Its season ends then.' : 'Its season is over.';
  }
  if (!reason) return `Best from ${formatRange(first.window)}.`;
  const [sentence = ''] = describeReasons([reason]).split(/(?<=[.!?])\s/);
  return sentence;
}

/** Which of several alike a job is: its bed, or its tree. */
export function placeWords(task: Task, names: PlotNames): string {
  const name = task.treeId ? treeWords(task.treeId, names) : task.bedId && names.bed(task.bedId);
  return name || task.title;
}

/** Days within which the last chance to pick is worth a word. */
const ENDS_SOON_DAYS = 14;
/** A crop is not said to have been ready since a day that has only just been. */
const JUST_READY_DAYS = 3;

/** What stands under a crop that is ready: 'Bed 1, ready since about Tue 22 Sep', or 'mid Apr'. */
export function harvestWords(task: Task, today: ISODate, names: PlotNames): RowWords {
  const { from, to } = task.window;
  // This season. That a tree was picked last year says nothing about its fruit now.
  const lastPicked = lastPickedOf(task);
  const days = daysBetween(from, today);
  const since = days > NEAR_DAYS ? formatAbout(from) : `about ${formatDay(from)}`;
  const ready = days < JUST_READY_DAYS ? 'ready about now' : `ready since ${since}`;
  const endsSoon = daysBetween(today, to) <= ENDS_SOON_DAYS;
  const next = task.reasons.find((reason) => reason.kind === 'follow-on');
  const wanted =
    next &&
    (next.date > today
      ? `The next crop needs the ground from ${formatDay(next.date)}.`
      : 'The next crop is waiting for the ground.');
  return {
    where: whereWords({ id: task.key, tasks: [task], window: task.window }, names),
    when: lastPicked ? `last picked ${formatRelative(lastPicked, today)}` : ready,
    why: wanted || (endsSoon ? `The season ends about ${formatDay(to)}.` : ''),
  };
}

/** How much to pour, at a glance: ['4', 'cans'], or ['3', 'min'] with a hose or a drip line. */
export function pourFigure(
  litres: number,
  defaults: Plot['defaults'],
): [figure: string, unit: string] {
  const units = unitsFor(litres, defaults);
  if (defaults.wateringMethod !== 'can') return [String(units), 'min'];
  return [String(units), units === 1 ? 'can' : 'cans'];
}

/** What was poured: 'A good soak, about 40 litres', and for several beds 'About 310 litres in all'. */
export function pouredWords(
  events: readonly Pick<WateringEvent, 'kind' | 'litres' | 'method'>[],
  defaults: Plot['defaults'],
  /** The butt that it came from. */
  butt?: Pick<Structure, 'name'>,
): string {
  const [first, ...others] = events;
  if (first && others.length === 0) return wateringWords(first, defaults, butt);
  const litres = events.reduce((sum, event) => sum + event.litres, 0);
  return `${upperFirst(aboutLitres(litres))} in all${fromButt(butt)}`;
}

const areMany = (n: number, one: string, does: string, do_: string) =>
  `${plural(n, one)} ${n === 1 ? does : do_}`;

/** Someone who goes to the plot once a week has to know what cannot wait for the next time. */
const PRESSING_DAYS = 7;

/**
 * The day in a sentence or two, with what cannot wait first: '2 beds need water and 1 job is due. 3
 * more can wait and 2 crops are ready.'
 */
export function leadSentence(
  { closing, overdue, today: open, harvest, next }: Agenda,
  thirstyBeds: number,
  today: ISODate,
): string {
  const limit = addDays(today, PRESSING_DAYS);
  const pressing = closing.length + overdue.length;
  const due = pressing + open.filter((job) => job.window.to < limit).length;
  const others = pressing + open.length - due;
  // Two plum trees are one crop.
  const crops = unique(harvest.map((task) => task.title)).length;
  const needs = [
    ...(thirstyBeds > 0 ? [areMany(thirstyBeds, 'bed', 'needs water', 'need water')] : []),
    ...(due > 0 ? [areMany(due, 'job', 'is due', 'are due')] : []),
  ];
  const chances = [
    ...(others > 0
      ? [due > 0 ? `${others} more can wait` : `${plural(others, 'job')} can be done`]
      : []),
    ...(crops > 0 ? [areMany(crops, 'crop', 'is ready', 'are ready')] : []),
  ];
  if (needs.length === 0 && chances.length === 0) {
    const nextUp =
      next && ` Next: ${midSentence(next.task.title)} ${fromWords(next.task, next.from, today)}.`;
    // Not that there is nothing to do: there is always something for the month.
    return `Nothing is due today.${nextUp ?? ''}`;
  }
  const first = needs.length > 0 ? joined(needs) : 'Nothing is pressing';
  return [first, joined(chances)]
    .filter(Boolean)
    .map((sentence) => `${sentence}.`)
    .join(' ');
}

// ── Frost ────────────────────────────────────────────────────────────────────

/** With a space that no line ends on. */
const degrees = (c: number) => `${Math.round(c) || 0}\u00a0°C`.replace('-', '−');

/** 'Ground frost' is possible for two reasons: the sky may stay clear, or the night is far ahead. */
function frostName({ night, isUnsure }: FrostWatch): string {
  const name = night.level === 'air-frost' ? 'Frost' : 'Ground frost';
  return isUnsure || night.level === 'ground-frost-possible' ? `${name} possible` : name;
}

/** 'tomorrow night', for a night after tonight that ends on that morning. */
function onNight(date: ISODate, today: ISODate): string {
  const evening = addDays(date, -1);
  return evening === addDays(today, 1) ? 'tomorrow night' : `on the night of ${formatDay(evening)}`;
}

/** 'the tomatoes in Beds 4 and 5, and the courgettes in Bed 2' */
export function plantsList(plants: readonly PlantAtRisk[], names: PlotNames): string {
  const beds = new Map<string, (string | undefined)[]>();
  for (const { crop, bedId, isHardeningOff } of plants) {
    const noun = cropNoun(crop);
    const bed = isHardeningOff ? undefined : bedId && names.bed(bedId);
    beds.set(noun, [...(beds.get(noun) ?? []), bed || undefined]);
  }
  return joined(
    [...beds].map(([noun, where]) => {
      const inBeds = nameList(unique(known(where)));
      return `the ${noun}${inBeds && ` in ${inBeds}`}`;
    }),
  );
}

/** What the frost warning says: which night, how cold and how sure, and what to do for which crops. */
export function frostWords(
  watch: FrostWatch,
  names: PlotNames,
  today: ISODate,
  shift: FrostShift | null = null,
): { title: string; text: string } {
  const { night, when, plants, nightsAway, isUnsure } = watch;
  const at = {
    'last-night': 'last night',
    tonight: 'tonight',
    later: onNight(night.date, today),
  }[when];
  const cold =
    night.level === 'air-frost'
      ? `Down to about ${degrees(night.tMinC)}.`
      : `The air goes down to about ${degrees(night.tMinC)}, and the ground gets colder.`;
  const own = night.learned && `${learnedWords(night.learned)}, and this allows for it.`;
  const doubt = isUnsure && `That is ${nightsAway} nights away, so it may well change.`;

  const inPots = plants.filter((p) => p.isHardeningOff);
  const inBeds = plants.filter((p) => !p.isHardeningOff);
  const isAutumn = monthOf(night.date) >= 8;
  // In the small hours it is dark already.
  const beforeDark = night.date === today ? '' : ' before dark';
  const advice: string[] = [];
  if (inBeds.length > 0) {
    const them = plantsList(inBeds, names);
    if (when === 'last-night') advice.push(`Check ${them}.`);
    else if (when === 'later') advice.push(`Have fleece ready for ${them}.`);
    else if (isAutumn) advice.push(`Pick what is ripe${beforeDark}, and cover ${them}.`);
    else advice.push(`Cover ${them} with fleece${beforeDark}.`);
  }
  if (inPots.length > 0) {
    const them = plantsList(inPots, names);
    if (when === 'last-night') advice.push(`Check ${them} that you are hardening off.`);
    else if (isUnsure) advice.push(`Be ready to bring in ${them} that you are hardening off.`);
    else advice.push(`Bring in ${them} that you are hardening off.`);
  }
  const changed = shift?.next === night.date && shiftWords(shift, today);
  const text = [cold, own, doubt, ...advice, changed].filter(Boolean).join(' ');
  return { title: `${frostName(watch)} ${at}`, text };
}

/** 'The forecast has changed: the night of Sat 2 Jan now looks milder, at about 3 °C.' */
function shiftWords(shift: FrostShift, today: ISODate): string {
  const { date, isTonight, kind, nowC } = shift;
  const when = isTonight ? 'tonight' : onNight(date, today);
  if (kind === 'sooner') return `The forecast has changed: the first frost was to be ${when}.`;
  const looks = isCloudier(shift)
    ? 'now looks cloudier or windier, so a frost is less likely'
    : `now looks milder, at about ${degrees(nowC)}`;
  return `The forecast has changed: ${when.replace(/^on /, '')} ${looks}.`;
}

/** No warmer than before, so it is the sky or the wind that keeps the frost off. */
const isCloudier = ({ tMinC, nowC }: FrostShift) => nowC <= tMinC;

/** When the frost that was warned of has gone from the forecast, and no other has come. */
export function frostGoneWords(shift: FrostShift, today: ISODate): { title: string; text: string } {
  const [was, now] = [degrees(shift.tMinC), degrees(shift.nowC)];
  const text = isCloudier(shift)
    ? `The forecast has changed. It is still about ${now}, but cloud or wind should keep the ground from freezing.`
    : was === now
      ? `The forecast has changed a little. At about ${now} the night is now just mild enough for what you have out.`
      : `The forecast has changed, from about ${was} to about ${now}. That is mild enough for what you have out.`;
  const when = shift.isTonight ? 'tonight' : onNight(shift.date, today);
  return { title: `Frost less likely ${when}`, text };
}
