/** Forecasts in plain sentences, the same on every screen. Never a single date. */
import { addDays, daysBetween, yearOf } from '../dates';
import {
  capital,
  formatAbout,
  formatDay,
  formatDuration,
  formatRange,
  formatSpell,
  small,
} from '../reasons/format';
import { cropNoun, harvestWords, isPerennial } from '../schedule';
import type { Crop, DateWindow, HarvestForecast, ISODate, MilestoneKey } from '../types';
import { emergenceOf, isUp } from './emergence';
import { later, widthOf } from './estimate';
import type { Foreseen, ForeseenTree } from './plot';
import { firstSeen, milestonesOf } from './sightings';

/** Whether it has been picked, so that only the end of it is still to come. */
export const isBegun = ({ basis }: Pick<HarvestForecast, 'basis'>): boolean =>
  basis.some((reason) => reason.kind === 'counted-since' && reason.event === 'firstHarvest');

/** The day on which the picking began, or 'about mid Jul' when nobody knew it better. */
const begunOn = ({ basis, firstHarvest }: HarvestForecast): string =>
  basis.some((r) => r.kind === 'counted-since' && r.event === 'firstHarvest' && r.about)
    ? `about ${formatAbout(firstHarvest.from)}`
    : formatDay(firstHarvest.from);

/** The day on which the grower said that it was ready. */
const saidReady = ({ basis }: HarvestForecast): ISODate | undefined =>
  basis.flatMap((r) => (r.kind === 'readiness' && r.answer === 'ready' ? [r.date] : [])).at(0);

/** Further ahead than this, a day without its year would be taken for one that comes sooner. */
const THIS_SEASON_DAYS = 330;
const yearWords = (date: ISODate, today: ISODate): string =>
  daysBetween(today, date) > THIS_SEASON_DAYS ? ` ${yearOf(date)}` : '';

/** '13 to 24 Jun', or 'late Jul to early Sep' for a guess that is no more exact than that. */
const windowWords = ({ firstHarvest, confidence }: HarvestForecast, today: ISODate): string =>
  formatRange(firstHarvest, { about: confidence === 'low' }) + yearWords(firstHarvest.from, today);

const ready = (crop: Crop) => `Ready to ${harvestWords(crop).verb.toLowerCase()}`;

/** For a row in a list: 'Ready to pick about 13 to 24 Jun.' */
export function forecastInShort(forecast: HarvestForecast, crop: Crop, today: ISODate): string {
  const { firstHarvest, lastHarvest } = forecast;
  if (isBegun(forecast)) return untilWords(forecast, crop, today);
  const since = saidReady(forecast);
  if (since) return `${ready(crop)} since ${formatDay(since)}.`;
  if (firstHarvest.to < today) {
    // What stays is picked every year, with or without a note of it.
    return isPerennial(crop) && lastHarvest.to >= today
      ? `In season, until about ${formatAbout(lastHarvest.to)}.`
      : `${ready(crop)} by now, or nearly.`;
  }
  if (firstHarvest.to === today) return `${ready(crop)} about now.`;
  if (firstHarvest.from <= today) {
    return `${ready(crop)} between now and about ${dayOrAbout(firstHarvest.to, forecast)}.`;
  }
  return `${ready(crop)} about ${windowWords(forecast, today)}.`;
}

/** The whole of it, for the page of a planting. */
export function forecastInFull(forecast: HarvestForecast, crop: Crop, today: ISODate): string {
  const short = forecastInShort(forecast, crop, today);
  const { firstHarvest, likelyFirst, confidence } = forecast;
  if (firstHarvest.from <= today || saidReady(forecast) || isBegun(forecast)) return short;
  const away = awayWords(firstHarvest, today);
  if (widthOf(firstHarvest) < 7) return `${short}${away}`;
  const likely =
    confidence === 'low'
      ? formatAbout(likelyFirst)
      : `the week of ${dayOf(later(mondayOf(likelyFirst), firstHarvest.from))}`;
  return `${short.slice(0, -1)}, most likely ${likely}.${away}`;
}

/** Further off than this, the dates say more than a count of months. */
const COUNTED_DAYS = 180;

/** ' That is 6 to 8 weeks away.' A range, because a crop is not ready on a day that is known. */
function awayWords({ from, to }: DateWindow, today: ISODate): string {
  if (daysBetween(today, from) > COUNTED_DAYS) return '';
  return ` That is ${formatDuration([daysBetween(today, from), daysBetween(today, to)])} away.`;
}

/** 'Picking since 3 Jul, until about mid Sep.' */
function untilWords(forecast: HarvestForecast, crop: Crop, today: ISODate) {
  const { lastHarvest } = forecast;
  if (widthOf(lastHarvest) === 0 && lastHarvest.to <= today) {
    const { done } = harvestWords(crop);
    return `${capital(done)} from ${begunOn(forecast)} to ${formatDay(lastHarvest.to)}.`;
  }
  const since = `${capital(harvestWords(crop).doing)} since ${begunOn(forecast)}`;
  if (lastHarvest.to < today) return `${since}.`;
  return `${since}, until about ${formatAbout(lastHarvest.to)}.`;
}

const dayOf = (date: ISODate) => formatRange({ from: date, to: date });
const dayOrAbout = (date: ISODate, { confidence }: HarvestForecast) =>
  confidence === 'low' ? formatAbout(date) : dayOf(date);

function mondayOf(date: ISODate): ISODate {
  // formatDay knows the weekday already.
  const at = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(formatDay(date).slice(0, 3));
  return addDays(date, -at);
}

/** What the grower could look for, and what it is worth. Null when there is nothing to look for. */
export function whatWouldHelp(one: Foreseen | ForeseenTree, today: ISODate): string | null {
  const { forecast } = one;
  const next = forecast?.nextMilestone;
  if (!forecast || !next || isBegun(forecast)) return null;
  const crop = cropOf(one);
  const label = milestonesOf(crop).find(({ key }) => key === next.key)?.label;
  if (!label) return null;
  const { from } = next.window;
  const when = from <= today ? 'now' : `from about ${formatAbout(from)}`;
  const look = `Look for this ${when}: ${small(label)}.`;
  const width = widthOf((one.ifSeen(next.key) ?? forecast).firstHarvest);
  return width < widthOf(forecast.firstHarvest)
    ? `${look} Noting it narrows this to about ${formatSpell(Math.max(1, width))}.`
    : look;
}

export const cropOf = (one: Foreseen | ForeseenTree): Crop =>
  'tree' in one ? one.crop : one.ctx.crop;

/** Something to look for on a crop, and when it was seen this time. */
export interface GrowthStep {
  key: MilestoneKey;
  label: string;
  note?: string | undefined;
  seenOn: ISODate | null;
  /** The likeliest to be seen next. */
  isNext: boolean;
  /** When that is due. Only for the next one. */
  due?: DateWindow | undefined;
}

/** What there is to see on a crop, in the order in which it comes, and last the signs of its end. */
export function growthSteps(one: Foreseen | ForeseenTree, today: ISODate): GrowthStep[] {
  const crop = cropOf(one);
  // What stays has everything again each year.
  const since = isPerennial(crop) || 'tree' in one ? `${yearOf(today)}-01-01` : '';
  const seen = one.signs.observations.filter(({ date }) => date >= since);
  const onTheWay = milestonesOf(crop);
  const signsOfTheEnd = (crop.milestones ?? []).filter((m) => !onTheWay.includes(m));
  const comesUp = 'tree' in one ? null : emergenceOf(one.planting, one.ctx);
  const isSown = comesUp !== null;
  const steps = [
    ...(isSown ? [{ key: 'germinated' as const, label: 'Seedlings up', note: undefined }] : []),
    ...onTheWay.filter(({ key }) => !isSown || key !== 'germinated'),
    ...signsOfTheEnd,
  ];
  // Seedlings that nobody has spoken of for this long are up, or the crop would have been given up.
  const isWaiting = comesUp && today <= comesUp.doubtful && !isUp(one.signs.observations);
  const next = isWaiting
    ? { key: 'germinated', window: comesUp.window }
    : one.forecast?.nextMilestone;
  return steps.map(({ key, label, note }) => {
    const seenOn = firstSeen(seen, key);
    const isNext = seenOn === null && key === next?.key;
    return { key, label, note, seenOn, isNext, ...(isNext && { due: next?.window }) };
  });
}

/** 'Broad beans are running about 10 days late.' */
export function driftWords({ driftDays, status }: HarvestForecast, crop: Crop): string | null {
  if (status !== 'late' && status !== 'early') return null;
  return `About ${formatSpell(Math.abs(driftDays))} ${status === 'late' ? 'later' : 'earlier'} than the plan for the ${cropNoun(crop)}.`;
}
