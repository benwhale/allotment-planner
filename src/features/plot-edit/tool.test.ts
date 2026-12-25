import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Vec } from '@/domain/geometry';
import type { Shape } from '@/domain/types';
import {
  hitTest,
  type MapLayout,
  type MapPointer,
  type MapState,
  type MapTarget,
  type MapToolContext,
  useMapStore,
} from '@/map';
import { useEdits } from './edits';
import { edgePush, editTool, finishEditing, startEditing, stopEditing, tapped } from './tool';

const saved = vi.hoisted(() => [] as unknown[][]);
const flushed = vi.hoisted(() => ({ count: 0 }));
const settled = vi.hoisted(() => [] as unknown[][]);
// Not the real one with a few parts replaced: that would load the whole app, this tool included.
vi.mock('./edits', async () => {
  const { create } = await import('zustand');
  return {
    useEdits: create(() => ({ drag: null, copying: null })),
    save: async (...args: unknown[]) => void saved.push(args),
    adjust: (...args: unknown[]) => void saved.push(args),
    remove: async (...args: unknown[]) => void saved.push(['remove', ...args]),
    flush: async () => void flushed.count++,
    settle: async (...args: unknown[]) => void settled.push(args),
  };
});

vi.mock('./adding', () => ({
  duplicate: async (...args: unknown[]) => void saved.push(['duplicate', ...args]),
}));

const rect = (x: number, y: number, w: number, h: number): Shape => ({ type: 'rect', x, y, w, h });
const layout = {
  plot: { widthCm: 1000, heightCm: 600 },
  areas: [{ id: 'path', kind: 'path', shape: rect(0, 0, 1000, 600) }],
  beds: [
    { id: 'one', name: 'Bed 1', shape: rect(100, 200, 300, 120) },
    { id: 'two', name: 'Bed 2', shape: rect(500, 200, 300, 120) },
    { id: 'locked', name: 'Bed 3', shape: rect(500, 400, 300, 120), locked: true },
  ],
  trees: [{ id: 'tree', name: 'Plum tree', x: 700, y: 260, canopyRadiusCm: 80 }],
  structures: [],
} as unknown as MapLayout;

const bed = (id: string): MapTarget => ({ kind: 'bed', id });
const path: MapTarget = { kind: 'area', id: 'path' };

/** Pixels on the screen for one centimetre. The map stands still, and points are in centimetres. */
let zoom = 1;
const ctx = (): MapToolContext => {
  const map = useMapStore.getState();
  const { drafts } = map;
  const beds = layout.beds.map((b) => ({ ...b, shape: drafts[b.id] ?? b.shape }));
  const scene = { layout: { ...layout, beds } };
  return {
    ...map,
    getState: useMapStore.getState,
    scene,
    zoom: () => zoom,
    toWorld: (p: Vec) => p,
    hitTest: (at: Vec) => hitTest(scene.layout, at, 1),
    reveal: () => {},
  } as unknown as MapToolContext;
};
const pointer = (type: MapPointer['type'], at: Vec, dragging = false): MapPointer => ({
  type,
  pointerId: 1,
  pointerType: 'touch',
  screen: at,
  world: at,
  dragging,
  shiftKey: false,
  time: 0,
});
const touch = (type: MapPointer['type'], x: number, y: number, dragging = false) =>
  editTool.onPointer?.(pointer(type, { x, y }, dragging), ctx());
const press = (key: string, more: Partial<KeyboardEvent> = {}) =>
  editTool.onKey?.({ key, ...more } as KeyboardEvent, ctx());
const map = () => useMapStore.getState();

beforeEach(() => {
  useMapStore.setState({
    mode: 'edit',
    selection: bed('one'),
    drafts: {},
    settling: [],
    turn: 0,
    viewport: { width: 1000, height: 600 },
    insets: { top: 0, right: 0, bottom: 0, left: 0 },
  });
  saved.length = 0;
  settled.length = 0;
  zoom = 1;
});
afterEach(() => {
  touch('cancel', 0, 0);
});

it('starts from what is stored, which may be another plot since the last time', () => {
  const now = { widthCm: 1200, heightCm: 500, northBearingDeg: 0 };
  useEdits.setState({ plot: { now, rev: 9 }, height: { id: 'tree', cm: 300, rev: 9 } });
  startEditing(bed('one'));
  expect(useEdits.getState()).toMatchObject({ plot: null, height: null });
  expect(useMapStore.getState()).toMatchObject({ mode: 'edit', selection: bed('one') });
});

describe('a finger on the map', () => {
  it('takes hold of what is selected, and of nothing else', () => {
    expect(touch('down', 250, 260)).toBe(true);
    touch('cancel', 250, 260);
    expect(touch('down', 600, 260)).toBe(false); // another bed
    expect(touch('down', 950, 550)).toBe(false); // the path
    useMapStore.setState({ selection: null });
    expect(touch('down', 250, 260)).toBe(false);
  });

  it('never moves a thing outside the mode, or one that is locked', () => {
    useMapStore.setState({ mode: 'view' });
    expect(touch('down', 250, 260)).toBe(false);
    useMapStore.setState({ mode: 'edit', selection: bed('locked') });
    expect(touch('down', 650, 460)).toBe(false);
  });

  it('moves the map, and nothing on it, while copies are laid out', () => {
    useEdits.setState({ copying: { shapes: [] } as never });
    expect(touch('down', 250, 260)).toBe(false);
    useEdits.setState({ copying: null });
    expect(touch('down', 250, 260)).toBe(true);
  });

  it('takes a bed from under a tree, but a path only where nothing lies on it', () => {
    useMapStore.setState({ selection: bed('two') });
    expect(touch('down', 700, 262)).toBe(true);
    touch('cancel', 700, 262);
    useMapStore.setState({ selection: path });
    expect(touch('down', 250, 262)).toBe(false);
    expect(touch('down', 450, 462)).toBe(true);
  });

  it('draws the bed under it, and saves it when it lifts', () => {
    touch('down', 250, 260);
    touch('move', 256, 262);
    expect(map().drafts).toEqual({});
    touch('move', 260, 262, true); // from here on it counts
    touch('move', 300, 303, true);
    expect(map().drafts).toEqual({ one: rect(140, 240, 300, 120) });
    expect(useEdits.getState().drag).toMatchObject({ grip: { type: 'move' }, at: { x: 300 } });
    touch('up', 300, 303);
    expect(saved).toMatchObject([
      [{ name: 'Bed 1', shape: rect(100, 200, 300, 120) }, 'move', rect(140, 240, 300, 120)],
    ]);
    expect(useEdits.getState().drag).toBeNull();
  });

  it('saves nothing when the bed ends where it began, or a second finger comes down', () => {
    touch('down', 250, 260);
    touch('move', 260, 260, true);
    touch('move', 263, 262, true);
    touch('up', 263, 262);
    touch('down', 250, 260);
    touch('move', 260, 260, true);
    touch('move', 400, 400, true);
    touch('cancel', 400, 400);
    expect(saved).toEqual([]);
    expect(map().drafts).toEqual({});
  });

  it('goes back to an earlier change that is still being saved', () => {
    const earlier = rect(140, 200, 300, 120);
    useMapStore.setState({ drafts: { one: earlier } });
    touch('down', 250, 260);
    touch('move', 260, 260, true);
    touch('move', 400, 400, true);
    expect(settled).toEqual([]);
    touch('cancel', 400, 400);
    expect(map().drafts).toEqual({ one: earlier });
    // Its own save found the draft of the drag and left that alone, so somebody else has to do it.
    expect(settled).toEqual([['one', earlier]]);
  });

  it('lets go when Done is pressed meanwhile, and the bed stays where it is seen', async () => {
    touch('down', 250, 260);
    touch('move', 260, 260, true);
    touch('move', 300, 300, true);
    const { count } = flushed;
    await finishEditing();
    const there = rect(140, 240, 300, 120);
    expect(saved).toMatchObject([[{ name: 'Bed 1' }, 'move', there]]);
    expect(flushed.count).toBeGreaterThan(count);
    expect(map()).toMatchObject({ mode: 'view', selection: null });
    expect(useEdits.getState().drag).toBeNull();
    // The finger is still on the map, and moves nothing any more.
    touch('move', 400, 400, true);
    touch('up', 400, 400);
    expect(map().drafts).toEqual({ one: there });
    expect(saved).toHaveLength(1);
  });

  it('puts the bed back when the map is taken away meanwhile', () => {
    touch('down', 250, 260);
    touch('move', 260, 260, true);
    touch('move', 300, 300, true);
    stopEditing();
    expect(map()).toMatchObject({ mode: 'view', drafts: {} });
    expect(saved).toEqual([]);
  });

  it('resizes by a corner and turns by the handle above', () => {
    touch('down', 402, 322);
    touch('move', 410, 330, true);
    touch('move', 460, 351, true);
    touch('up', 460, 351);
    expect(saved[0]?.slice(1)).toEqual(['resize', rect(100, 200, 350, 140)]);
    touch('down', 250, 148);
    touch('move', 260, 148, true);
    touch('move', 460, 270, true);
    touch('up', 460, 270);
    expect(saved[1]?.slice(1)).toMatchObject(['turn', { rotationDeg: 90 }]);
  });

  it.each([
    ['in steps of 5 cm from close by', 2, 7, 105],
    ['in steps of 10 cm from further off', 1, 17, 120],
    // A finger is 40 cm wide on a map this small, but the bed can still be moved by less than that.
    ['past where it was, however small the map', 0.2, 24, 120],
  ])('moves a bed %s', (_, scale, by, x) => {
    zoom = scale;
    touch('down', 250, 260);
    touch('move', 260, 260, true);
    touch('move', 260 + by, 260, true);
    expect(map().drafts).toEqual({ one: rect(x, 200, 300, 120) });
  });

  it('leaves the map to another tool that has been switched on', () => {
    const isActive = (toolId: string | null) =>
      editTool.isActive?.({ ...map(), toolId } as MapState);
    expect([null, editTool.id, 'draw'].map(isActive)).toEqual([true, true, false]);
  });

  it('saves what the buttons did before it starts something new', () => {
    const { count } = flushed;
    touch('down', 250, 260);
    expect(flushed.count).toBe(count);
    touch('move', 260, 260, true);
    expect(flushed.count).toBe(count + 1);
  });
});

describe('near the edge of the screen', () => {
  const clear = { x: 0, y: 0, w: 390, h: 500 };

  it('moves the map, faster the closer the finger is', () => {
    const push = (x: number, y: number) => edgePush({ x, y }, clear, { x: 200, y: 250 });
    expect(push(200, 250)).toEqual({ x: 0, y: 0 });
    expect(push(22, 250)).toEqual({ x: 7, y: 0 });
    expect(push(390, 498)).toEqual({ x: -14, y: -13 });
    expect(push(-50, 900)).toEqual({ x: 14, y: -14 });
  });

  it('waits until a finger that took hold there has gone on from it', () => {
    const start = { x: 33, y: 470 };
    const push = (x: number, y: number) => edgePush({ x, y }, clear, start);
    expect(push(33, 470)).toEqual({ x: 0, y: 0 });
    expect(push(10, 493)).toEqual({ x: 0, y: 0 });
    expect(push(-13, 516)).toEqual({ x: 7, y: -7 });
    // The other edges are as they always are.
    expect(push(368, 22)).toEqual({ x: -7, y: 7 });
  });
});

describe('a tap', () => {
  const at = (x: number, y: number) => hitTest(layout, { x, y }, 1);

  it('selects what is on top, then what is beneath it', () => {
    const tree: MapTarget = { kind: 'tree', id: 'tree' };
    expect(tapped(layout, at(700, 260), null)).toEqual(tree);
    expect(tapped(layout, at(700, 260), tree)).toEqual(bed('two'));
    // Back to the tree, and not on to the path beneath them both.
    expect(tapped(layout, at(700, 260), bed('two'))).toEqual(tree);
    expect(tapped(layout, at(250, 260), bed('one'))).toEqual(bed('one'));
  });

  it('beside a bed lets it go, and selects a path only when nothing is selected', () => {
    expect(tapped(layout, at(950, 550), bed('one'))).toBeNull();
    expect(tapped(layout, at(950, 550), null)).toEqual(path);
    expect(tapped(layout, at(950, 550), path)).toEqual(path);
    expect(tapped(layout, [], null)).toBeNull();
  });

  it('on a handle changes nothing', () => {
    const tap = (x: number, y: number) =>
      editTool.onTap?.({ screen: { x, y }, world: { x, y }, hits: at(x, y) }, ctx());
    expect(tap(420, 335)).toBe(true);
    expect(map().selection).toEqual(bed('one'));
    tap(450, 460);
    expect(map().selection).toBeNull();
    // What is locked has none.
    useMapStore.setState({ selection: bed('locked') });
    tap(820, 535);
    expect(map().selection).toBeNull();
    useMapStore.setState({ mode: 'view' });
    expect(tap(250, 260)).toBe(false); // the map's own business
  });

  it('on the next bed selects that, however far a handle reaches from far off', () => {
    zoom = 0.25;
    const world = { x: 520, y: 460 };
    const tap = (hits: MapTarget[]) => editTool.onTap?.({ screen: world, world, hits }, ctx());
    tap([path]);
    expect(map().selection).toEqual(bed('one'));
    tap(at(world.x, world.y));
    expect(map().selection).toEqual(bed('locked'));
  });
});

describe('keys', () => {
  it('nudge the selected thing the way they point on the screen', () => {
    useMapStore.setState({ turn: 90 });
    expect(press('ArrowRight')).toBe(true);
    const [thing, change, make] = saved[0] as [{ shape: Shape }, string, (now: Shape) => Shape];
    expect(change).toBe('move');
    // On a map turned a quarter clockwise, the right is the top of the plot.
    expect(make(thing.shape)).toEqual(rect(100, 190, 300, 120));
    press('ArrowDown', { shiftKey: true });
    const [, , one] = saved[1] as [unknown, unknown, (now: Shape) => Shape];
    expect(one(thing.shape)).toEqual(rect(101, 200, 300, 120));
  });

  it('delete it', () => {
    expect(press('Delete')).toBe(true);
    expect(saved).toMatchObject([['remove', { name: 'Bed 1' }]]);
  });

  it('let it go, and then leave the mode', async () => {
    press('Escape');
    expect(map()).toMatchObject({ selection: null, mode: 'edit' });
    press('Escape');
    await Promise.resolve(); // saved first
    expect(map()).toMatchObject({ selection: null, mode: 'view' });
  });

  it('move the map as always when nothing is selected, or outside the mode', () => {
    useMapStore.setState({ selection: null });
    expect(press('ArrowRight')).toBe(false);
    useMapStore.setState({ mode: 'view', selection: bed('one') });
    for (const key of ['ArrowRight', 'Delete', 'Escape']) expect(press(key)).toBe(false);
    useMapStore.setState({ mode: 'edit' });
    expect(press('z', { ctrlKey: true })).toBe(false);
    useMapStore.setState({ selection: bed('locked') });
    expect(press('ArrowRight')).toBe(true);
    expect(saved).toEqual([]);
  });
});
