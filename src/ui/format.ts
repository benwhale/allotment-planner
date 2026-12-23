/** Turns stored values into plain UK English (docs/02-design.md §5.4). */
import { daysBetween, yearOf } from '../domain/dates';
import { areaM2, unrotatedBounds } from '../domain/geometry';
import type { ISODate, Settings, Shape } from '../domain/types';

export type LengthUnit = Settings['lengthUnit'];

const number = (value: number, digits: number) =>
  value.toLocaleString('en-GB', { maximumFractionDigits: digits });

/** 340 → "3.4 m", "340 cm" or "11 ft 2 in". */
export function formatLength(cm: number, unit: LengthUnit = 'm'): string {
  if (unit === 'cm') return `${number(Math.round(cm), 0)} cm`;
  if (unit === 'm') return `${number(cm / 100, 2)} m`;
  const inches = Math.round(cm / 2.54);
  const [feet, rest] = [Math.trunc(inches / 12), Math.abs(inches % 12)];
  if (feet === 0) return `${inches} in`;
  return rest === 0 ? `${feet} ft` : `${feet} ft ${rest} in`;
}

/** The size of a shape before it was turned: "1.2 × 3 m", or "1.8 m across" for a circle. */
export function formatSize(shape: Shape, unit: LengthUnit = 'm'): string {
  if (shape.type === 'circle') return `${formatLength(shape.r * 2, unit)} across`;
  const { w, h } = unrotatedBounds(shape);
  if (unit === 'm') return `${number(w / 100, 2)} × ${number(h / 100, 2)} m`;
  if (unit === 'cm') return `${number(w, 0)} × ${number(h, 0)} cm`;
  return `${formatLength(w, unit)} × ${formatLength(h, unit)}`;
}

export function formatArea(shape: Shape): string {
  return `${number(areaM2(shape), 1)} m²`;
}

const at = (date: ISODate) => new Date(`${date}T12:00:00Z`);
const day = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short' });
const weekday = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', weekday: 'short' });
const month = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', month: 'short' });

/** "Thu 14 May", with the year when it is not this one. */
export function formatDate(date: ISODate, today?: ISODate): string {
  const year = today && yearOf(date) !== yearOf(today) ? ` ${yearOf(date)}` : '';
  return `${weekday.format(at(date))} ${day.format(at(date))}${year}`;
}

/** "Today", "Yesterday", "Tomorrow", then "Thu 14 May". */
export function formatDay(date: ISODate, today: ISODate): string {
  const days = daysBetween(today, date);
  if (days === 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  if (days === -1) return 'Yesterday';
  return formatDate(date, today);
}

/** For exact windows: "12 to 26 Mar", "28 Mar to 9 Apr". */
export function formatRange(from: ISODate, to: ISODate): string {
  if (from === to) return day.format(at(from));
  const sameMonth = from.slice(0, 7) === to.slice(0, 7);
  return `${sameMonth ? Number(from.slice(8)) : day.format(at(from))} to ${day.format(at(to))}`;
}

/** For estimates: "late Jul to early Oct". */
export function formatRoughRange(from: ISODate, to: ISODate): string {
  const [a, b] = [roughly(from), roughly(to)];
  return a === b ? a : `${a} to ${b}`;
}

function roughly(date: ISODate): string {
  const d = Number(date.slice(8));
  return `${d <= 10 ? 'early' : d <= 20 ? 'mid' : 'late'} ${month.format(at(date))}`;
}

/** "3 days", "1 day". */
export function plural(count: number, one: string, many = `${one}s`): string {
  return `${number(count, 0)} ${count === 1 ? one : many}`;
}

/** How long ago a moment was: "just now", "5 hours ago", "3 days ago". */
export function formatAgo(then: number, now: number): string {
  const minutes = Math.floor((now - then) / 60_000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${plural(minutes, 'minute')} ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${plural(hours, 'hour')} ago`;
  return `${plural(Math.floor(hours / 24), 'day')} ago`;
}
