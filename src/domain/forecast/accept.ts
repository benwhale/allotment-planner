/** What to store when a change to the plan is accepted: all of it, for one step that can be undone. */
import { localBedShape } from '../geometry';
import {
  choiceOf,
  editWindow,
  frostUnderCover,
  isTransplanted,
  logStage,
  methodOf,
  nextPlan,
  seasonYearOf,
  withVariety,
} from '../schedule';
import { frostOr, isMovable } from '../schedule/resolve';
import { fitPlants, spacingOf, usualLayout } from '../spacing';
import type { Bed, Crop, ISODate, New, PlanAdjustment, Planting } from '../types';
import type { AdjustRecords, Plot } from './options';

type NewPlanting = Omit<New<Planting>, 'seed'>;
type Wanted = NonNullable<PlanAdjustment['create']>[number];

export interface Acceptance {
  /** Only the fields that change. One that is undefined is to be taken away. */
  changed: { id: string; fields: { [K in keyof Planting]?: Planting[K] | undefined } }[];
  /** Plans that something else takes the place of. */
  removed: string[];
  /** `guests` are plantings that grow among it from now on, as they were to among the one before. */
  added: (NewPlanting & { guests?: string[] })[];
  /** What is added are the repeat sowings of one crop, the first of them first. */
  isSeries?: boolean;
  jobs: { title: string; due: ISODate; bedId: string }[];
}

export interface AcceptPlot extends Pick<Plot, 'all' | 'frost' | 'today'> {
  records: Pick<AdjustRecords, 'beds' | 'crop' | 'variety'>;
}

export function acceptance(adjustment: PlanAdjustment, plot: AcceptPlot): Acceptance {
  const { changes, moves = [], drops = [], create = [], jobs = [], bedId } = adjustment;
  const { all, today } = plot;
  const known = new Map(all.map((one) => [one.planting.id, one]));
  const changed = new Map<string, Acceptance['changed'][number]['fields']>();
  const change = (id: string, fields: Acceptance['changed'][number]['fields']) =>
    changed.set(id, { ...changed.get(id), ...fields });

  for (const { plantingId: id, stage, from, to } of changes) {
    const one = known.get(id);
    if (!one || !isMovable(stage)) continue;
    const { planting, ctx } = one;
    const { plan, pinned } = editWindow(
      { ...planting, ...changed.get(id) } as Planting,
      stage,
      { from, to },
      ctx,
    );
    const seasonYear = ctx.crop.perennial ? undefined : seasonYearOf(plan);
    change(id, {
      plan,
      pinned: pinned.length > 0 ? pinned : undefined,
      ...(seasonYear && { seasonYear }),
    });
  }

  for (const { plantingId: id, bedId: to, region, hostId } of moves) {
    change(id, { bedId: to, region, hostId });
    // What was to grow among it goes along.
    for (const { planting } of all) {
      if (planting.hostId === id) change(planting.id, { bedId: to, region });
    }
  }

  // What was sown stays on record as failed. What was only planned never was.
  const removed: string[] = [];
  // Any other crop that is dropped is only in the way, whatever has become of it.
  const isAgain = (id: string) => adjustment.key.startsWith(`${id}:adjust:again:`);
  for (const id of drops) {
    const one = known.get(id);
    if (!one || !isStarted(one.planting)) removed.push(id);
    else change(id, { ...(isAgain(id) && neverCameUp(one, today)), failed: true });
  }
  // What was only planned to grow among it goes as well. What grows there already stays, by itself.
  for (const { planting } of guestsLeftBy(adjustment, all)) {
    if (isStarted(planting)) change(planting.id, { hostId: undefined });
    else removed.push(planting.id);
  }

  return {
    changed: [...changed].map(([id, fields]) => ({ id, fields })),
    removed,
    added: create.flatMap((wanted) => {
      const row = planted(wanted, plot, today);
      const guests = guestsOf(sownAgain(wanted, drops), all).map(({ planting }) => planting.id);
      return row ? [{ ...row, ...(guests.length > 0 && { guests }) }] : [];
    }),
    ...(create.length > 1 && { isSeries: true }),
    jobs: jobs.map((job) => ({ ...job, bedId })),
  };
}

/** Seed that never came up leaves its ground free from today. In a seedbed elsewhere it held none. */
function neverCameUp({ planting, ctx: { crop } }: Plot['all'][number], today: ISODate) {
  const isInPlace = !isTransplanted(methodOf(crop, planting.methodId));
  return {
    ...(isInPlace && logStage(planting, 'clear', today, crop)),
    failedWhy: { cause: 'no-show' as const },
  };
}

const isStarted = (planting: Planting | undefined): boolean => {
  const { sowIndoors, sowDirect, plantOut } = planting?.actual ?? {};
  return Boolean(sowIndoors ?? sowDirect ?? plantOut);
};

const guestsOf = (drops: readonly string[], all: Plot['all']) =>
  all.filter(
    ({ planting: { id, hostId } }) => hostId && drops.includes(hostId) && !drops.includes(id),
  );

/** The crop that is dropped only to be sown again. What grows among it stays with the new one. */
const sownAgain = ({ like }: Wanted, drops: readonly string[]): string[] =>
  drops.filter((id) => id === like);

/** What was to grow among a crop that goes and does not come back. */
function guestsLeftBy({ drops = [], create = [] }: PlanAdjustment, all: Plot['all']) {
  const back = create.flatMap((wanted) => sownAgain(wanted, drops));
  return guestsOf(drops, all).filter(({ planting }) => !back.includes(planting.hostId as string));
}

/** What is given up along with the crops that a change drops, without being named in it. */
export const givenUpWith = (adjustment: PlanAdjustment, all: Plot['all']): Crop[] =>
  guestsLeftBy(adjustment, all).flatMap(({ planting, ctx }) =>
    isStarted(planting) ? [] : [ctx.crop],
  );

function planted(
  wanted: Wanted,
  { records, all, frost }: AcceptPlot,
  today: ISODate,
): NewPlanting | null {
  const { cropId, methodId, bedId, region, window, like, growItemId } = wanted;
  const { varietyId, varietyName, seedPacketId } = wanted;
  const bed = records.beds.find(({ id }) => id === bedId);
  const crop = records.crop(cropId);
  if (!bed || !crop) return null;
  const variety = records.variety(cropId, varietyId);
  const model = all.find(({ planting }) => planting.id === like);
  const choice = model
    ? { ...choiceOf(model.planting, model.ctx), method: methodOf(crop, methodId) }
    : { crop, variety, method: methodOf(crop, methodId) };
  const there = frostUnderCover(frostOr(frost, today), bed.cover);
  const plan = nextPlan(choice, there, window?.from ?? today);
  return {
    plotId: bed.plotId,
    bedId,
    cropId,
    methodId,
    ...(region && { region }),
    ...(growItemId && { growItemId }),
    ...(varietyId && { varietyId }),
    ...(varietyName && { varietyName }),
    ...(seedPacketId && { seedPacketId }),
    plan,
    actual: {},
    seasonYear: seasonYearOf(plan) ?? Number(today.slice(0, 4)),
    ...(model ? sameAs(model.planting) : setOutIn(bed, withVariety(crop, variety), wanted)),
  };
}

/** Sown again, it is of the same kind and stands the same way. */
function sameAs({
  varietyId,
  varietyName,
  seedPacketId,
  layout,
  spacing,
  support,
  rowDirectionDeg,
  plantCount,
}: Planting) {
  return {
    layout,
    ...(varietyId && { varietyId }),
    ...(varietyName && { varietyName }),
    ...(seedPacketId && { seedPacketId }),
    ...(spacing && { spacing }),
    ...(support && { support }),
    ...(rowDirectionDeg !== undefined && { rowDirectionDeg }),
    ...(plantCount !== undefined && { plantCount }),
  };
}

function setOutIn(
  bed: Bed,
  crop: Crop,
  { region, plants: plantCount, rowDirectionDeg }: Wanted,
): Pick<Planting, 'layout' | 'plantCount' | 'rowDirectionDeg'> {
  const layout = usualLayout(crop);
  const fit = fitPlants(region ?? localBedShape(bed.shape), spacingOf(crop), layout, {
    ...(plantCount !== undefined && { plantCount }),
    ...(rowDirectionDeg !== undefined && { rowDirectionDeg }),
  });
  return {
    layout,
    ...(fit.pattern !== 'scatter' && {
      plantCount: fit.count,
      rowDirectionDeg: fit.rowDirectionDeg,
    }),
  };
}
