/** A bed with crops from the library, for the tests on crops that share their ground. */
import { builtInCrops } from '../../data/crops';
import { methodOf, nextPlan, planFrom, usualMethod } from '../schedule';
import { frost } from '../schedule/test-crops';
import { usualLayout } from '../spacing';
import type { Crop, ISODate, Planting, Rect } from '../types';
import { type Standing, standing, unsaved } from './join';

export const today = '2027-01-05';

export const aBed: { id: string; cover: 'open'; shape: Rect } = {
  id: 'bed',
  cover: 'open',
  shape: { type: 'rect', x: 0, y: 0, w: 300, h: 120 },
};

export const libraryCrop = (id: string): Crop => {
  const found = builtInCrops.find((crop) => crop.id === id);
  if (!found) throw new Error(`No ${id} in the library`);
  return found;
};

/** A crop that has all of the bed, planned for this year as the app would, unless told otherwise. */
export function inBed(
  cropId: string,
  over: Partial<Planting> = {},
  day: ISODate = today,
): Standing {
  const growing = { crop: libraryCrop(cropId), variety: undefined };
  const method = over.methodId
    ? methodOf(growing.crop, over.methodId)
    : usualMethod(growing, frost, today);
  const planting = unsaved({
    id: cropId,
    plotId: 'plot',
    bedId: aBed.id,
    cropId,
    methodId: method.id,
    layout: usualLayout(growing.crop),
    seasonYear: 2027,
    plan: nextPlan({ ...growing, method }, frost, today),
    actual: {},
    ...over,
  });
  return standing(planting, { ...growing, frost, today: day });
}

/** Its dates when it is started in one way between two days. */
export function startedFrom(
  cropId: string,
  methodId: Planting['methodId'],
  start: { from: ISODate; to: ISODate },
): Pick<Planting, 'methodId' | 'plan'> {
  const crop = libraryCrop(cropId);
  const method = methodOf(crop, methodId);
  return { methodId, plan: planFrom({ crop, variety: undefined, method }, start, frost) };
}

/** The same planting on another day, with whatever has changed by then. */
export const later = (
  { planting, ctx }: Standing,
  day: ISODate,
  over: Partial<Planting> = {},
): Standing => standing({ ...planting, ...over }, { ...ctx, today: day });

export const idsOf = (some: readonly Standing[] | undefined): string[] | undefined =>
  some?.map(({ planting }) => planting.id);
