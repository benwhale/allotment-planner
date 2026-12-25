/** "Edit layout" on the map: what fingers and keys do while it is on, and how it is turned on. */
import type { MapTool } from '@/app/extensions';
import { type Bounds, translate, type Vec } from '@/domain/geometry';
import type { Shape } from '@/domain/types';
import {
  isBackground,
  isDeepEqual,
  type MapLayout,
  type MapPointer,
  type MapTarget,
  type MapToolContext,
  nextSelection,
  useMapStore,
} from '@/map';
import { duplicate } from './adding';
import { adjust, flush, remove, type Shaping, save, settle, useEdits } from './edits';
import { type Dragged, dragged } from './model/drag';
import { type Grip, gripAt } from './model/handles';
import { keptOnPlot, toPlot } from './model/shape';
import type { Around } from './model/snapping';
import { isFreed, linesOf, neighboursOf, type Thing, thingOf } from './thing';

export const toolId = 'edit-layout';

// ── In and out ───────────────────────────────────────────────────────────────

export function startEditing(target?: MapTarget): void {
  const { select, setMode } = useMapStore.getState();
  // All that was changed before is stored, and a backup may have taken its place since.
  useEdits.setState({ plot: null, height: null });
  if (target) select(target);
  setMode('edit');
}

/** `Done`: everything is saved as it is seen, and what was selected for editing is let go as well. */
export async function finishEditing(): Promise<void> {
  letGo(true);
  await flush();
  useMapStore.getState().select(null);
  stopEditing();
}

export function stopEditing(): void {
  letGo(false);
  void flush();
  useMapStore.getState().setMode('view');
}

// ── Snapping ─────────────────────────────────────────────────────────────────

/** A finger is this far off without noticing, but never more than this many centimetres. */
const REACH_PX = 8;
const REACH_CM = 15;
/** From this close by, in pixels per centimetre, half steps of the grid are easy to tell apart. */
const CLOSE_UP = 1.2;

function aroundOf(layout: MapLayout, thing: Thing, ctx: MapToolContext): Around {
  const zoom = ctx.zoom();
  return {
    neighbours: neighboursOf(layout, thing),
    plot: { w: layout.plot.widthCm, h: layout.plot.heightCm },
    turn: ctx.getState().turn,
    reach: Math.min(REACH_CM, REACH_PX / zoom),
    step: zoom >= CLOSE_UP ? 5 : 10,
  };
}

// ── Dragging ─────────────────────────────────────────────────────────────────

/** The finger that has taken hold of something. */
interface Hold {
  thing: Thing;
  grip: Grip;
  /** Where the drag began on the plot. A finger moves a little before it counts as one. */
  from: Vec | null;
  around: Around;
  /** The draft from before the drag, of a change that is still being saved. */
  earlier: Shape | null;
  shape: Shape;
  /** What it was held by a moment ago, to notice when it catches on something new. */
  caught: string;
  screen: Vec;
  /** Where it took hold, in pixels too. */
  start: Vec;
}
let hold: Hold | null = null;

const shapingOf = (grip: Grip): Shaping =>
  grip.type === 'move' ? 'move' : grip.type === 'turn' ? 'turn' : 'resize';

function takeHold(event: MapPointer, ctx: MapToolContext): boolean {
  const { mode, selection, turn, drafts } = ctx.getState();
  const { layout } = ctx.scene;
  const thing = mode === 'edit' ? thingOf(layout, selection) : null;
  // While copies are laid out, a finger moves the map to look at them.
  if (!thing || thing.record.locked || useEdits.getState().copying) return false;
  const grip = gripAt(thing.shape, event.world, { zoom: ctx.zoom(), turn });
  if (!grip) return false;
  // A path is all around the beds. A finger that starts on one of them is not after the path.
  const top = ctx.hitTest(event.world)[0];
  if (grip.type === 'move' && thing.isGround && top?.id !== thing.target.id) return false;
  hold = {
    thing,
    grip,
    from: null,
    around: aroundOf(layout, thing, ctx),
    earlier: drafts[thing.target.id] ?? null,
    shape: thing.shape,
    caught: '',
    screen: event.screen,
    start: event.screen,
  };
  return true;
}

function drag(to: Vec, ctx: MapToolContext): void {
  if (!hold) return;
  const { thing, grip, from, around, screen } = hold;
  if (!from) {
    // What the buttons did just before is a step of its own.
    void flush();
    hold.from = to;
    return;
  }
  const result = dragged(grip, thing.shape, { from, to }, around, {
    lines: linesOf(thing),
    isFreed: isFreed(thing, useEdits.getState().freed),
  });
  if (result) {
    if (!isDeepEqual(result.shape, hold.shape)) {
      hold.shape = result.shape;
      ctx.setDraft(thing.target.id, result.shape);
    }
    tick(result);
  }
  const { lines = [], gaps = [], same = null } = result ?? {};
  useEdits.setState({ drag: { thing, grip, at: screen, lines, gaps, same } });
}

/** A small tap in the hand, on phones that can, when it catches on something new. */
function tick({ lines, gaps, same }: Dragged): void {
  if (!hold) return;
  const caught = JSON.stringify([lines.map((l) => [l.axis, l.at]), gaps.length, same]);
  const isNew = caught !== hold.caught && (lines.length > 0 || gaps.length > 0 || same !== null);
  hold.caught = caught;
  if (isNew) navigator.vibrate?.(5);
}

function letGo(isKept: boolean): void {
  if (!hold) return;
  const { thing, grip, from, earlier, shape } = hold;
  hold = null;
  stopPanning();
  useEdits.setState({ drag: null });
  if (!from) return;
  if (!isKept || isDeepEqual(shape, thing.shape)) {
    useMapStore.getState().setDraft(thing.target.id, earlier);
    if (earlier) void settle(thing.target.id, earlier);
    return;
  }
  void save(thing, shapingOf(grip), shape);
}

// ── Reaching the edge of the screen ──────────────────────────────────────────

/** The map moves along when a finger is this close to its edge, faster the closer it is. */
const EDGE_PX = 44;
const FASTEST_PX = 14;
/**
 * But not before the finger is this much further out than where it took hold. A handle can be that
 * close to the edge itself, and a bed must not grow by metres for a finger that hardly moved.
 */
const FURTHER_PX = 24;

let frame = 0;

function stopPanning(): void {
  cancelAnimationFrame(frame);
  frame = 0;
}

function panAtEdge(ctx: MapToolContext): void {
  if (frame || hold?.grip.type === 'turn') return;
  const next = () => {
    frame = 0;
    if (!hold?.from) return;
    const { viewport, insets } = ctx.getState();
    const by = edgePush(
      hold.screen,
      {
        x: insets.left,
        y: insets.top,
        w: viewport.width - insets.left - insets.right,
        h: viewport.height - insets.top - insets.bottom,
      },
      hold.start,
    );
    if (by.x === 0 && by.y === 0) return;
    ctx.panBy(by.x, by.y);
    drag(ctx.toWorld(hold.screen), ctx);
    frame = requestAnimationFrame(next);
  };
  frame = requestAnimationFrame(next);
}

/**
 * How far to move the map in one frame for a finger near the edge of what can be seen of it, which
 * took hold at `start`.
 */
export function edgePush(at: Vec, clear: Bounds, start: Vec): Vec {
  const push = (value: number, began: number, from: number, size: number) => {
    const before = Math.min(from + EDGE_PX, began - FURTHER_PX) - value;
    const after = value - Math.max(from + size - EDGE_PX, began + FURTHER_PX);
    const closeness = Math.min(1, Math.max(0, before, after) / EDGE_PX);
    return Math.round(closeness * FASTEST_PX) * (before > after ? 1 : -1) || 0;
  };
  return { x: push(at.x, start.x, clear.x, clear.w), y: push(at.y, start.y, clear.y, clear.h) };
}

// ── Taps and keys ────────────────────────────────────────────────────────────

const isSame = (a: MapTarget | null | undefined, b: MapTarget | null) =>
  a?.kind === b?.kind && a?.id === b?.id;

/**
 * What a tap selects. A path or grass is chosen only when nothing else is: around a selected bed,
 * a tap on it lets the bed go, as a tap beside something does everywhere.
 */
export function tapped(
  layout: MapLayout,
  hits: readonly MapTarget[],
  selection: MapTarget | null,
): MapTarget | null {
  const isGround = ({ kind, id }: MapTarget) =>
    kind === 'area' && layout.areas.some((a) => a.id === id && isBackground(a));
  const things = hits.filter((h) => !isGround(h));
  if (things.length > 0) return nextSelection(things, selection);
  if (!selection) return hits[0] ?? null;
  return hits.find((h) => isSame(h, selection)) ?? null;
}

const arrows: Record<string, Vec> = {
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
};

/** How far one press moves a thing. */
export const NUDGE_CM = 10;

/** Moves a thing by a step in a direction that is seen on the screen. */
export function nudge(thing: Thing, seen: Vec, cm: number, layout: MapLayout): void {
  const by = toPlot({ x: seen.x * cm, y: seen.y * cm }, useMapStore.getState().turn);
  const plot = { w: layout.plot.widthCm, h: layout.plot.heightCm };
  adjust(thing, 'move', (now) => keptOnPlot(translate(now, by.x, by.y), plot));
}

function onKey(event: KeyboardEvent, ctx: MapToolContext): boolean {
  if (ctx.getState().mode !== 'edit' || event.altKey) return false;
  const { layout } = ctx.scene;
  const thing = thingOf(layout, ctx.getState().selection);
  if (event.ctrlKey || event.metaKey) {
    if (!thing || event.key.toLowerCase() !== 'd') return false;
    void duplicate(thing.target);
    return true;
  }
  if (event.key === 'Escape') {
    if (thing) ctx.select(null);
    else void finishEditing();
    return true;
  }
  if (!thing) return false;
  if (event.key === 'Delete' || event.key === 'Backspace') {
    void remove(thing);
    return true;
  }
  const arrow = arrows[event.key];
  if (!arrow) return false;
  if (!thing.record.locked) nudge(thing, arrow, event.shiftKey ? 1 : NUDGE_CM, layout);
  return true;
}

export const editTool: Omit<MapTool, 'WorldOverlay' | 'ScreenOverlay'> = {
  id: toolId,
  order: 10,
  // Other tools say so in `toolId` when they need the map to themselves.
  isActive: (state) => state.toolId === null || state.toolId === toolId,

  onPointer(event, ctx) {
    if (event.type === 'down') return takeHold(event, ctx);
    if (!hold) return false;
    hold.screen = event.screen;
    if (event.type === 'move') {
      if (!event.dragging) return true;
      drag(event.world, ctx);
      panAtEdge(ctx);
    } else {
      letGo(event.type === 'up');
    }
    return true;
  },

  onTap({ world, hits, isByKey }, ctx) {
    const { mode, selection, turn } = ctx.getState();
    // A key presses one thing and nothing around it, so the map can select that as usual.
    if (mode !== 'edit' || isByKey) return false;
    const { layout } = ctx.scene;
    const thing = thingOf(layout, selection);
    const grip =
      thing && !thing.record.locked && gripAt(thing.shape, world, { zoom: ctx.zoom(), turn });
    const next = tapped(layout, hits, selection);
    // A tap on a handle was meant for the handle. With the whole plot in view, though, the handles
    // of one bed reach as far as the middle of the next.
    const isBeside = next !== null && !hits.some((h) => isSame(h, selection));
    if (!grip || grip.type === 'move' || isBeside) ctx.select(next);
    // The arrows in the sheet move the corner that was tapped, while they are there.
    else if (grip.type === 'corner' && useEdits.getState().corner !== null) {
      useEdits.setState({ corner: grip.corner });
    }
    return true;
  },

  onKey,
};
