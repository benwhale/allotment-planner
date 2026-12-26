/** From what the user taps to litres, which is what gets stored. */
import { areaM2 } from '../geometry';
import type { Bed, Plot, WateringEvent } from '../types';
import type { BedWater } from './bed-water';
import { EFFICIENCY } from './column';

export type WateringChoice =
  | { kind: 'soak' }
  | { kind: 'light' }
  | { kind: 'cans'; cans: number }
  | { kind: 'litres'; litres: number }
  | { kind: 'minutes'; minutes: number };

/** A quick freshen-up, and the least that a good soak can mean where nothing asks for water. */
export const LIGHT_MM = 5;
/** Half-way between the 15 and 25 mm that research 03 §2.3 calls a proper soak. */
const USUAL_SOAK_MM = 20;

/** What has to be known about a bed to turn a tap into litres. */
export type SoakSize = Pick<BedWater, 'bedId' | 'needLitres' | 'soakLitres' | 'wateredAreaM2'>;

/** For a bed whose water is not known, because there is no weather to work it out from. */
export function usualSoak(bed: Bed, { wateringMethod }: Plot['defaults']): SoakSize {
  const wateredAreaM2 = areaM2(bed.shape);
  const soakLitres = (USUAL_SOAK_MM * wateredAreaM2) / EFFICIENCY[wateringMethod];
  return { bedId: bed.id, needLitres: 0, soakLitres, wateredAreaM2 };
}

/**
 * The fields of a `WateringEvent` that depend on the choice. A soak is what the bed asks for, or a
 * soak of everything in it when it asks for nothing. A light watering is for the same plants, and
 * never more than a soak.
 */
export function resolveWatering(
  choice: WateringChoice,
  water: Omit<SoakSize, 'bedId'>,
  defaults: Plot['defaults'],
): Pick<WateringEvent, 'kind' | 'litres' | 'method'> {
  // Minutes are not counted with a can. A drip line runs by the minute as well as a hose does.
  const { wateringMethod } = defaults;
  const method = choice.kind === 'minutes' && wateringMethod === 'can' ? 'hose' : wateringMethod;
  const sprinkle = (LIGHT_MM * water.wateredAreaM2) / EFFICIENCY[method];
  const soak = water.needLitres || Math.max(water.soakLitres, sprinkle);
  const litres = () => {
    switch (choice.kind) {
      case 'soak':
        return wholeLitres(soak);
      case 'light':
        return Math.max(1, Math.min(sprinkle, soak));
      case 'cans':
        return choice.cans * defaults.canLitres;
      case 'litres':
        return choice.litres;
      case 'minutes':
        return choice.minutes * defaults.hoseLitresPerMin;
    }
  };
  return { kind: choice.kind, litres: Math.max(0, Math.round(litres())), method };
}

/** A need as it is written down: rounded up, so that it is enough, but not for a few drops. */
const wholeLitres = (litres: number): number => Math.max(1, Math.ceil(litres - 0.05));

/**
 * Whole cans to carry. Nobody carries part of one, but a splash over does not mean another trip. It
 * counts whole litres, so that a need comes to the same number of cans before and after it is met.
 */
export function cansFor(litres: number, canLitres: number): number {
  return litres <= 0 ? 0 : Math.max(1, Math.ceil(wholeLitres(litres) / canLitres - 0.25));
}

/** An amount in what the plot is watered with: whole cans to carry, or whole minutes to stand there. */
export function unitsFor(
  litres: number,
  { wateringMethod, canLitres, hoseLitresPerMin }: Plot['defaults'],
): number {
  if (wateringMethod === 'can') return cansFor(litres, canLitres);
  return litres <= 0 ? 0 : Math.max(1, Math.round(wholeLitres(litres) / hoseLitresPerMin));
}

/** What so many cans, or minutes, come to. */
export const litresIn = (
  units: number,
  { wateringMethod, canLitres, hoseLitresPerMin }: Plot['defaults'],
): number => units * (wateringMethod === 'can' ? canLitres : hoseLitresPerMin);

/** So many cans, or minutes, as something to write down. */
export const choiceOf = (units: number, { wateringMethod }: Plot['defaults']): WateringChoice =>
  wateringMethod === 'can' ? { kind: 'cans', cans: units } : { kind: 'minutes', minutes: units };

/** How many of something an amount was, such as cans of 10 litres. Null when it was not a round number. */
export function howMany(litres: number, each: number): number | null {
  const n = Math.round(litres / each);
  return n > 0 && Math.round(n * each) === Math.round(litres) ? n : null;
}

/**
 * How many minutes a watering ran. The flow is that of the user's hose or drip line, whichever they
 * use now, so nobody can tell for the other one.
 */
export function minutesOf(
  { litres, method }: Pick<WateringEvent, 'litres' | 'method'>,
  { wateringMethod, hoseLitresPerMin }: Plot['defaults'],
): number | null {
  const isItsFlow = method === (wateringMethod === 'drip' ? 'drip' : 'hose');
  return isItsFlow ? howMany(litres, hoseLitresPerMin) : null;
}
