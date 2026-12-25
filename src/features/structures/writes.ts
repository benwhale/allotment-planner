/** Everything this feature saves. Each call is one step that can be undone, and returns its id. */
import { type Layout, type RecordPatch, repo } from '@/db';
import { centroid, translate, type Vec } from '@/domain/geometry';
import { nextName, structureWords } from '@/domain/names';
import type { Structure, WateringEvent } from '@/domain/types';
import { type Butt, levelSeen, type Spot } from '@/domain/water';
import type { PlotTime } from '@/domain/weather';

type Saved = Promise<number | null>;

export async function changeStructure(
  id: string,
  patch: RecordPatch<'structures'>,
  label = 'Structure',
): Saved {
  return (await repo.update('structures', id, patch, label)).historyId;
}

/**
 * How much a butt holds. A new one starts out empty, until the user says how full it looks. One that
 * has a level keeps it as a share, because that is how it was seen.
 */
export function setSize({ id, butt }: Structure, capacityL: number, now: PlotTime): Saved {
  const level = butt
    ? { ...butt, levelL: (butt.levelL * capacityL) / butt.capacityL }
    : emptyFrom(now);
  return changeStructure(id, { butt: { ...level, capacityL } }, 'Water butt');
}

/** Rain counts from the hour in which it comes to the plot. */
const emptyFrom = ({ date, hour }: PlotTime) => ({ levelL: 0, levelAt: date, levelHour: hour });

/** What fills a butt. Neither of the two stands for the user, with a hose or from a stream. */
export type FilledBy = Pick<Butt['butt'], 'roofStructureId' | 'roofAreaM2'>;

export function setRoof({ id, butt }: Butt, filledBy: FilledBy): Saved {
  const { roofStructureId: _, roofAreaM2: __, ...level } = butt;
  return changeStructure(id, { butt: { ...level, ...filledBy } }, 'Water butt');
}

/** How full the user sees that it is, from 0 to 1. */
export function noteLevel(
  butt: Butt,
  share: number,
  now: PlotTime,
  waterings: WateringEvent[],
): Saved {
  const seen = levelSeen(butt, share * butt.butt.capacityL, now, waterings);
  return changeStructure(butt.id, { butt: { ...butt.butt, ...seen } }, 'Water butt level');
}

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
export async function dismissTip(key: string): Saved {
  const row = { taskKey: key, state: 'dismissed' } as const;
  return (await repo.add('taskStates', row, 'Water butt tip')).historyId;
}
