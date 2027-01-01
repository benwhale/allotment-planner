/** The size of the plot, its ground and where its north is. */
import { db, type RecordPatch, readLayout, repo, type Tx } from '@/db';
import { placesMoved } from '@/domain/beds';
import { translate, type Vec } from '@/domain/geometry';
import type { Bed, Plot, Polygon, Shape, Surface } from '@/domain/types';
import { isDeepEqual, type MapLayout, type MapTurn } from '@/map';
import {
  attempt,
  flush,
  handOver,
  isAhead,
  later,
  type PlotNumbers,
  press,
  scope,
  useEdits,
} from './edits';
import type { Corner } from './model/form';
import { northFor } from './model/north';
import { isOutside, movedIn, plotResized } from './model/plot-size';
import { resized, type Size } from './model/shape';
import { type Thing, tables, thingsOn } from './thing';

const label = 'Change the plot';

const numbersOf = ({ widthCm, heightCm, northBearingDeg }: Plot): PlotNumbers => ({
  widthCm,
  heightCm,
  northBearingDeg,
});

/** The numbers to show, which may be ahead of the plot on the screen. */
export const plotNow = (
  plot: Plot,
  draft: { now: PlotNumbers; rev?: number } | null,
): PlotNumbers => (draft && isAhead(draft, plot) ? draft.now : numbersOf(plot));

/** Presses that follow each other are one step, as they are for whatever stands on the plot. */
function adjustPlot(
  { plot }: MapLayout,
  part: string,
  patch: Partial<PlotNumbers>,
  store: (now: PlotNumbers, base: PlotNumbers) => Promise<number | null>,
  isTyping: boolean,
): void {
  const save = (now: PlotNumbers, base: PlotNumbers) => {
    const draft = useEdits.getState().plot;
    return later(async () => {
      if (!isDeepEqual(now, base)) await attempt('The plot', () => store(now, base));
      handOver('plot', draft, await db.plots.get(plot.id));
    });
  };
  const drawn = plotNow(plot, useEdits.getState().plot);
  const now = press(`plot ${part}`, drawn, (n) => ({ ...n, ...patch }), save, isTyping);
  useEdits.setState({ plot: { now } });
}

/** No plot is smaller or larger than this, in centimetres. */
const SMALLEST_CM = 100;
export const LARGEST_CM = 10_000;
const withinReason = (cm: number) => Math.min(Math.max(SMALLEST_CM, cm), LARGEST_CM);

/** Gives the plot another size, as it is seen. The corner that `stays` keeps what is close to it. */
export function resizePlot(
  layout: MapLayout,
  wanted: Size,
  { stays, turn, isTyping }: { stays: Corner; turn: MapTurn; isTyping: boolean },
): void {
  const seen = { w: withinReason(wanted.w), h: withinReason(wanted.h) };
  const sizeOf = ({ widthCm: w, heightCm: h }: PlotNumbers): Size => ({ w, h });
  const { size } = plotResized(sizeOf(numbersOf(layout.plot)), seen, stays, turn);
  const store = (now: PlotNumbers, base: PlotNumbers) =>
    storeSize(sizeOf(now), plotResized(sizeOf(base), seen, stays, turn).by);
  const part = `size from ${stays.x} ${stays.y}`;
  adjustPlot(layout, part, { widthCm: size.w, heightCm: size.h }, store, isTyping);
}

async function storeSize(size: Size, by: Vec): Promise<number | null> {
  const layout = await readLayout();
  if (!layout) return null;
  const { plot } = layout;
  const { historyId } = await repo.transaction(
    label,
    async (tx) => {
      if (by.x !== 0 || by.y !== 0) {
        // Nothing has moved: it is measured from another corner, in earlier years as well.
        for (const thing of thingsOn(layout)) {
          const { target, record, shape } = thing;
          if (target.kind === 'bed')
            await tx.update('beds', target.id, placesMoved(record as Bed, by));
          else await put(tx, thing, translate(shape, by.x, by.y));
        }
      }
      const boundary = plot.boundary && boundaryAfter(plot.boundary, size, by);
      const patch = { widthCm: size.w, heightCm: size.h, ...(boundary && { boundary }) };
      await tx.update('plots', plot.id, patch);
    },
    { scope },
  );
  return historyId;
}

/** An outline of its own grows on the sides on which the plot does. */
function boundaryAfter(boundary: Polygon, size: Size, by: Vec): Polygon {
  const sides = { x: by.x === 0 ? 1 : -1, y: by.y === 0 ? 1 : -1 } as const;
  const next = resized(boundary, size, sides);
  return translate(next.type === 'polygon' ? next : boundary, by.x, by.y);
}

async function put(tx: Tx, { target: { kind, id } }: Thing, shape: Shape): Promise<void> {
  if (kind !== 'tree') {
    await tx.update(tables[kind], id, { shape } as RecordPatch<'beds'>);
  } else if (shape.type === 'circle') {
    await tx.update('trees', id, { x: shape.cx, y: shape.cy });
  }
}

/** Says which way the top of the map faces, as it is seen: 0 is north and 90 is east. */
export function turnNorth(
  layout: MapLayout,
  heading: number,
  { turn, isTyping }: { turn: MapTurn; isTyping: boolean },
): void {
  const northBearingDeg = northFor(heading, turn);
  const store = async () => (await changePlot(layout.plot, { northBearingDeg })).historyId;
  adjustPlot(layout, 'north', { northBearingDeg }, store, isTyping);
}

export async function changeGround(plot: Plot, ground: Surface): Promise<void> {
  await flush();
  await attempt('The plot', async () => (await changePlot(plot, { ground })).historyId);
}

const changePlot = ({ id }: Plot, patch: RecordPatch<'plots'>) =>
  repo.update('plots', id, patch, label, { scope });

// ── Beside the plot ──────────────────────────────────────────────────────────

const sizeOfPlot = ({ widthCm: w, heightCm: h }: Plot): Size => ({ w, h });

/** Whatever reaches over the edge. The leaves of a tree may. */
export const thingsOutside = (layout: MapLayout): Thing[] =>
  thingsOn(layout).filter(({ target, shape }) =>
    isOutside(target.kind === 'tree' ? trunkOf(shape) : shape, sizeOfPlot(layout.plot)),
  );

/** The middle of a tree, with nothing round it. */
const trunkOf = (shape: Shape): Shape => (shape.type === 'circle' ? { ...shape, r: 0 } : shape);

/** Moves them in, but for what is locked. */
export async function moveAllIn(): Promise<void> {
  await flush();
  const layout = await readLayout();
  if (!layout) return;
  const things = thingsOutside(layout).filter(({ record }) => !record.locked);
  const move = async (tx: Tx) => {
    for (const thing of things) {
      const { target, shape } = thing;
      const own = target.kind === 'tree' ? trunkOf(shape) : shape;
      await put(tx, thing, movedIn(own, sizeOfPlot(layout.plot)));
    }
  };
  await attempt(
    'The plot',
    async () => (await repo.transaction('Move things onto the plot', move, { scope })).historyId,
  );
}
