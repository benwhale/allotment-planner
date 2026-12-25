/** Everything this feature saves. Each call is one step that can be undone, and returns its id. */
import { db, type Layout, type RecordPatch, repo, type Tx } from '@/db';
import { centroid, translate, type Vec } from '@/domain/geometry';
import { nextName, structureWords } from '@/domain/names';
import type { ISODate, Structure } from '@/domain/types';
import {
  type Butt,
  type ButtLevel,
  isButt,
  levelResized,
  levelSeen,
  linkKey,
  type Spot,
} from '@/domain/water';
import type { PlotTime } from '@/domain/weather';
import { zoneOf } from '@/services/water';

type Saved = Promise<number | null>;

const step = async (label: string, write: (tx: Tx) => Promise<unknown>): Saved =>
  (await repo.transaction(label, write)).historyId;

export async function changeStructure(
  id: string,
  patch: RecordPatch<'structures'>,
  label = 'Structure',
): Saved {
  return (await repo.update('structures', id, patch, label)).historyId;
}

const wateringsOn = async (date: ISODate) =>
  (await db.wateringEvents.where({ date }).toArray()).filter((w) => w.deletedAt === null);

/**
 * How much a butt holds. A new one starts out empty, until the user says how full it looks. One that
 * has a level was seen to be half full, say, so it stays half full.
 */
export const setSize = (structure: Structure, capacityL: number, now: PlotTime): Saved =>
  step('Water butt', async (tx) => {
    const resized = async (butt: Butt) => {
      const waterings = await wateringsOn(butt.butt.levelAt);
      const levelL = levelResized(butt, capacityL, waterings, await zoneOf(tx, butt));
      return { ...butt.butt, levelL };
    };
    const level = isButt(structure) ? await resized(structure) : emptyFrom(now);
    await tx.update('structures', structure.id, { butt: { ...level, capacityL } });
  });

/** Rain counts from the hour in which it comes to the plot. */
const emptyFrom = ({ date, hour }: PlotTime) => ({ levelL: 0, levelAt: date, levelHour: hour });

/** What fills a butt. Neither of the two stands for the user, with a hose or from a stream. */
export type FilledBy = Pick<Butt['butt'], 'roofStructureId' | 'roofAreaM2'>;

const withRoof = (
  { roofStructureId: _, roofAreaM2: __, ...level }: Butt['butt'],
  filledBy: FilledBy,
): Butt['butt'] => ({ ...level, ...filledBy });

/** The user says that a roof fills it, and has done so all along. */
export const linkRoof = ({ id, butt }: Butt, roofStructureId: string): Saved =>
  changeStructure(id, { butt: withRoof(butt, { roofStructureId }) }, 'Water butt');

/**
 * From now on something else fills a butt. The rain until now is in it, so its level is written down
 * as it is. So is that of the others on the same roof, whose share changes with it.
 */
export function changeRoof(
  butt: Butt,
  filledBy: FilledBy,
  { structures }: Pick<Layout, 'structures'>,
  levels: ReadonlyMap<string, Pick<ButtLevel, 'levelL'>>,
  now: PlotTime,
): Saved {
  const roofs = [butt.butt.roofStructureId, filledBy.roofStructureId].filter(Boolean);
  const others = structures
    .filter(isButt)
    .filter((b) => b.id !== butt.id && roofs.includes(b.butt.roofStructureId));
  return step('Water butt', async (tx) => {
    const waterings = await wateringsOn(now.date);
    const asItIs = (one: Butt): Butt['butt'] => {
      const level = levels.get(one.id);
      return { ...one.butt, ...(level && levelSeen(one, level.levelL, now, waterings)) };
    };
    await tx.update('structures', butt.id, { butt: withRoof(asItIs(butt), filledBy) });
    for (const other of others) await tx.update('structures', other.id, { butt: asItIs(other) });
    // Whoever fills it by hand has answered whether the roof beside it does.
    if (!filledBy.roofStructureId && !filledBy.roofAreaM2) await dismiss(tx, linkKey(butt.id));
  });
}

/** How full the user sees that it is, from 0 to 1. */
export const noteLevel = (butt: Butt, share: number, now: PlotTime): Saved =>
  step('Water butt level', async (tx) => {
    const seen = levelSeen(butt, share * butt.butt.capacityL, now, await wateringsOn(now.date));
    await tx.update('structures', butt.id, { butt: { ...butt.butt, ...seen } });
  });

/** Puts a new butt where one would earn its keep, empty, with the roof that fills it. */
export async function putButt(
  { spot, capacityL, roofId }: { spot: Spot; capacityL: number; roofId?: string },
  { plot, structures }: Layout,
  now: PlotTime,
): Promise<{ id: string; historyId: number | null }> {
  const { result, historyId } = await repo.add(
    'structures',
    {
      plotId: plot.id,
      name: nextName(
        structureWords.waterbutt,
        structures.map((s) => s.name),
      ),
      kind: 'waterbutt',
      shape: {
        type: 'circle',
        cx: Math.round(spot.at.x),
        cy: Math.round(spot.at.y),
        r: spot.radiusCm,
      },
      z: Math.max(0, ...structures.map((s) => s.z)) + 1,
      butt: { capacityL, ...emptyFrom(now), ...(roofId && { roofStructureId: roofId }) },
    },
    'Water butt',
  );
  return { id: result.id, historyId };
}

/** Moves it so that its middle is at a place. */
export function moveTo({ id, shape }: Structure, at: Vec): Saved {
  const from = centroid(shape);
  const moved = translate(shape, at.x - from.x, at.y - from.y);
  return changeStructure(id, { shape: moved }, 'Move the water butt');
}

/** The user does not want to hear this tip again. */
export const dismissTip = (key: string): Saved => step('Water butt tip', (tx) => dismiss(tx, key));

async function dismiss(tx: Tx, taskKey: string): Promise<void> {
  const rows = await db.taskStates.where({ taskKey }).toArray();
  const known = rows.find((row) => row.deletedAt === null);
  if (known) await tx.update('taskStates', known.id, { state: 'dismissed' });
  else await tx.add('taskStates', { taskKey, state: 'dismissed' });
}
