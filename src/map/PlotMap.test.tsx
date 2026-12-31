import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { flushSync } from 'react-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Vec } from '../domain/geometry';
import { layoutWith, plantsOf } from './dev/fixtures';
import { LONG_PRESS_MS } from './gestures';
import { PlotMap, type PlotMapProps } from './PlotMap';
import { paintBed } from './scene';
import { createMapStore, type MapStore } from './store';
import { HELD_TAP } from './surface';
import type { MapLayer, MapSource, MapTap, MapTool, MapToolContext, SceneNode } from './types';

// The test browser has no layout, so the map is given a phone's size.
beforeEach(() => {
  document.documentElement.dataset.calm = ''; // the camera arrives at once
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(390);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(600);
});
afterEach(() => {
  delete document.documentElement.dataset.calm;
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const layout = layoutWith({
  beds: [
    { shape: { type: 'rect', x: 0, y: 300, w: 300, h: 120 } },
    { shape: { type: 'rect', x: 400, y: 300, w: 300, h: 120 } },
  ],
  trees: [{ x: 100, y: 100, canopyRadiusCm: 90 }],
  areas: [
    { kind: 'path', name: 'Bark path', shape: { type: 'rect', x: 0, y: 600, w: 900, h: 60 } },
  ],
});

function show(props: Partial<PlotMapProps> = {}) {
  const store = createMapStore();
  const view = render(<PlotMap layout={layout} today="2027-07-12" store={store} {...props} />);
  const surface = screen.getByRole('group', { name: 'Map of Test plot' });
  return { store, surface, ...view };
}

let clock = 0;
/** Sends a pointer event at a place on the plot, or at a screen point. */
function point(
  surface: HTMLElement,
  type: 'pointerdown' | 'pointermove' | 'pointerup',
  at: Vec,
  id = 1,
) {
  clock += 16;
  const event = new PointerEvent(type, {
    bubbles: true,
    pointerId: id,
    pointerType: 'touch',
    clientX: at.x,
    clientY: at.y,
    button: type === 'pointermove' ? -1 : 0,
  });
  Object.defineProperty(event, 'timeStamp', { value: clock });
  act(() => {
    surface.dispatchEvent(event);
  });
}
function tap(store: MapStore, surface: HTMLElement, world: Vec) {
  clock += 1000; // never a double tap
  const at = store.getState().toScreen(world);
  point(surface, 'pointerdown', at);
  point(surface, 'pointerup', at);
}
function doubleTap(store: MapStore, surface: HTMLElement, world: Vec) {
  const at = store.getState().toScreen(world);
  tap(store, surface, world);
  point(surface, 'pointerdown', at);
  point(surface, 'pointerup', at);
}

describe('PlotMap', () => {
  it('starts with the whole plot in view and every bed and tree as a labelled button', () => {
    const { store, surface } = show();
    expect(store.getState().viewport).toEqual({ width: 390, height: 600 });
    const names = within(surface)
      .getAllByRole('button')
      .map((b) => b.getAttribute('aria-label'));
    expect(names).toEqual(['Bed 1, empty', 'Bed 2, empty', 'Apple tree']);
  });

  it('draws a bed where it was when somebody looks at another day, but not to sketch on one', () => {
    const was = { type: 'rect' as const, x: 0, y: 0, w: 300, h: 120 };
    const earlier = [{ until: '2027-07-01', shape: was, corner: { x: 0, y: 0 } }];
    const shape = { ...was, x: 500 };
    const drawnAt: Record<string, number[]> = {};
    const source: MapSource = {
      id: 'spy',
      order: 1,
      useLooks: ({ beds: [bed] }, date) => {
        if (bed?.shape.type === 'rect') drawnAt[date] = [...(drawnAt[date] ?? []), bed.shape.x];
        return {};
      },
    };
    const sources = [source];
    const { store } = show({ layout: layoutWith({ beds: [{ shape, earlier }] }), sources });
    act(() => store.getState().setDate('2027-06-01'));
    expect(drawnAt['2027-06-01']?.at(-1)).toBe(500);
    act(() => store.getState().setMode('date'));
    act(() => store.getState().setDate('2027-05-01'));
    expect(drawnAt['2027-05-01']?.at(-1)).toBe(0);
    act(() => store.getState().setDate('2027-07-02'));
    expect(drawnAt['2027-07-02']?.at(-1)).toBe(500);
  });

  it('fits its names in the same picture in which it is turned', () => {
    const { store, container } = show();
    act(() => store.getState().setNames(true));
    const zoomOfNames = () => {
      const [, scale] =
        /scale\(([\d.]+)\)/.exec(
          container.querySelector('.map-label')?.getAttribute('transform') ?? '',
        ) ?? [];
      return 1 / Number(scale);
    };
    const { zoom } = store.getState().camera;
    expect(zoomOfNames()).toBeCloseTo(zoom);
    act(() => {
      flushSync(() => store.getState().setTurn(90));
      // What React puts off until later has not been done yet.
      expect(store.getState().camera.zoom).toBeGreaterThan(zoom * 1.2);
      expect(zoomOfNames()).toBeCloseTo(store.getState().camera.zoom);
    });
  });

  it('comes in with room for what lies over it, and glides when that changes later', () => {
    delete document.documentElement.dataset.calm;
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
    const { store } = show();
    const corner = () => store.getState().toScreen({ x: 0, y: 0 });
    const cover = (bottom: number) => act(() => store.getState().setInsets('strip', { bottom }));
    const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms));

    cover(200);
    const first = corner();
    wait(500);
    expect(corner()).toEqual(first);

    cover(0);
    expect(corner()).toEqual(first);
    wait(500);
    expect(corner()).not.toEqual(first);
  });

  it('swings round from how it lay when someone turns it, and not by itself', () => {
    const { store, container } = show();
    const animate = vi.fn();
    (container.querySelector('.map-table') as HTMLElement).animate = animate;
    delete document.documentElement.dataset.calm;
    act(() => store.getState().setTurn(90));
    expect(animate).not.toHaveBeenCalled();

    const { zoom } = store.getState().camera;
    act(() => store.getState().setTurn(180, true));
    const [first] = animate.mock.lastCall ?? [];
    expect(first.rotate).toEqual(['-90deg', '0deg']);
    expect(Number(first.scale[0])).toBeCloseTo(zoom / store.getState().camera.zoom);
    act(() => store.getState().setTurn(90, true));
    expect(animate.mock.lastCall?.[0].rotate).toEqual(['90deg', '0deg']);

    document.documentElement.dataset.calm = '';
    act(() => store.getState().setTurn(180, true));
    expect(animate).toHaveBeenCalledTimes(2);
  });

  it('selects what is tapped, and clears on empty ground', () => {
    const { store, surface } = show();
    tap(store, surface, { x: 450, y: 350 });
    expect(store.getState().selection).toEqual({ kind: 'bed', id: 'bed-1' });
    expect(screen.getByRole('button', { name: /^Bed 2/, pressed: true })).toBeDefined();
    expect(screen.getByTestId('map-selection')).toBeDefined();
    tap(store, surface, { x: 1200, y: 600 });
    expect(store.getState().selection).toBeNull();
    expect(screen.queryByTestId('map-selection')).toBeNull();
  });

  it('selects with the keyboard, and moves with keys', () => {
    const { store, surface } = show();
    fireEvent.keyDown(screen.getByRole('button', { name: /^Bed 1/ }), { key: 'Enter' });
    expect(store.getState().selection).toEqual({ kind: 'bed', id: 'bed-0' });
    expect(fireEvent.keyDown(surface, { key: 'Escape' })).toBe(false);
    expect(store.getState().selection).toBeNull();
    // The next one is for whatever else is open.
    expect(fireEvent.keyDown(surface, { key: 'Escape' })).toBe(true);

    const { camera } = store.getState();
    fireEvent.keyDown(surface, { key: '+' });
    expect(store.getState().camera.zoom).toBeGreaterThan(camera.zoom);
    const { x } = store.getState().camera;
    fireEvent.keyDown(surface, { key: 'ArrowRight' });
    expect(store.getState().camera.x).toBeGreaterThan(x);
    fireEvent.keyDown(surface, { key: '0' });
    expect(store.getState().camera.zoom).toBeCloseTo(camera.zoom);
    expect(store.getState().camera.x).toBeCloseTo(camera.x);
  });

  it('pans with a finger and never moves a bed', () => {
    const { store, surface } = show();
    act(() => store.getState().zoomBy(4));
    const from = { x: 200, y: 300 };
    const held = store.getState().toWorld({ x: 220, y: 300 });
    point(surface, 'pointerdown', from);
    point(surface, 'pointermove', { x: 220, y: 300 });
    point(surface, 'pointermove', { x: 180, y: 320 });
    clock += 500; // rests, so there is no fling
    point(surface, 'pointerup', { x: 180, y: 320 });
    const now = store.getState().toWorld({ x: 180, y: 320 });
    expect(now.x).toBeCloseTo(held.x);
    expect(now.y).toBeCloseTo(held.y);
    expect(store.getState().selection).toBeNull();
    expect(store.getState().drafts).toEqual({});
  });

  it('zooms to a bed on a double tap, and back out on the next', () => {
    const { store, surface } = show();
    const whole = store.getState().camera;
    doubleTap(store, surface, { x: 150, y: 360 });
    expect(store.getState().camera.zoom).toBeGreaterThan(whole.zoom * 2);
    doubleTap(store, surface, { x: 150, y: 360 });
    expect(store.getState().camera).toEqual(whole);
  });

  it('counts the second tap also when it came down on what the first had brought over the map', () => {
    const onTap = vi.fn((_: MapTap) => true);
    const isBusy = vi.fn(() => false);
    const { store, surface } = show({ tools: [{ id: 'pen', order: 1, isActive: isBusy, onTap }] });
    const { zoom } = store.getState().camera;
    const holdBack = () => act(() => void surface.dispatchEvent(new MouseEvent(HELD_TAP)));
    tap(store, surface, { x: 150, y: 360 });
    point(surface, 'pointerdown', { x: 200, y: 300 });
    point(surface, 'pointermove', { x: 220, y: 300 });
    point(surface, 'pointerup', { x: 220, y: 300 });
    holdBack(); // the last thing here was no tap
    expect(store.getState().camera.zoom).toBe(zoom);
    tap(store, surface, { x: 150, y: 360 });
    holdBack();
    expect(store.getState().camera.zoom).toBeGreaterThan(zoom * 2);
    expect(store.getState().selection).toEqual({ kind: 'bed', id: 'bed-0' });

    // To a tool it was a slip.
    isBusy.mockReturnValue(true);
    act(() => store.getState().fit());
    tap(store, surface, { x: 150, y: 360 });
    holdBack();
    expect(onTap).toHaveBeenCalledOnce();
    expect(store.getState().camera.zoom).toBe(zoom);
  });

  it.each([
    ['up', undefined, 300],
    ['down', 300, 120],
    ['away', 300, undefined],
  ])('does so for a tall bed when the sheet has gone %s in between', (_, before, after) => {
    const { store, surface } = show({
      layout: layoutWith({ beds: [{ shape: { type: 'rect', x: 600, y: 0, w: 120, h: 500 } }] }),
    });
    const whole = store.getState().camera;
    act(() => store.getState().setInsets('sheet', { bottom: before }, null));
    doubleTap(store, surface, { x: 660, y: 250 });
    const { zoom } = store.getState().camera;
    expect(zoom).toBeGreaterThan(whole.zoom * 1.5);
    act(() => store.getState().setInsets('sheet', { bottom: after }, null));
    expect(store.getState().camera.zoom).toBe(zoom);
    doubleTap(store, surface, { x: 660, y: 250 });
    expect(store.getState().camera.zoom).toBe(whole.zoom);
    act(() => store.getState().setInsets('sheet', null));
    expect(store.getState().camera).toEqual(whole);
  });

  it('goes on to another bed on a double tap, close as the map is', () => {
    const { store, surface } = show();
    const [one, two] = [
      { x: 150, y: 360 },
      { x: 450, y: 360 },
    ];
    doubleTap(store, surface, one);
    const { zoom } = store.getState().camera;
    doubleTap(store, surface, two);
    expect(store.getState().selection).toEqual({ kind: 'bed', id: 'bed-1' });
    expect(store.getState().camera.zoom).toBeCloseTo(zoom);
    expect(store.getState().toScreen({ x: 550, y: 360 }).x).toBeCloseTo(195);
    // Also when the sheet has been closed since.
    act(() => store.getState().select(null));
    doubleTap(store, surface, one);
    expect(store.getState().selection).toEqual({ kind: 'bed', id: 'bed-0' });
    expect(store.getState().camera.zoom).toBeCloseTo(zoom);
  });

  it('keeps the whole plot on a double tap on something too long to bring closer', () => {
    const hedge = { x: 0, y: 760, w: 1500, h: 40 };
    const { store, surface } = show({
      layout: {
        ...layout,
        areas: layoutWith({ areas: [{ kind: 'hedge', shape: { type: 'rect', ...hedge } }] }).areas,
      },
    });
    const whole = store.getState().camera;
    tap(store, surface, { x: 150, y: 360 });
    act(() => store.getState().setInsets('sheet', { bottom: 100 }, null));
    doubleTap(store, surface, { x: 700, y: 780 });
    expect(store.getState().selection?.kind).toBe('area');
    expect(store.getState().camera.zoom).toBe(whole.zoom);
  });

  it('goes in and out again on a tree with a bed under it', () => {
    const { store, surface } = show({
      layout: layoutWith({
        beds: [{ shape: { type: 'rect', x: 0, y: 0, w: 600, h: 200 } }],
        trees: [{ x: 100, y: 100, canopyRadiusCm: 90 }],
      }),
    });
    const whole = store.getState().camera;
    doubleTap(store, surface, { x: 100, y: 100 });
    expect(store.getState().camera.zoom).toBeGreaterThan(whole.zoom * 2);
    expect(store.getState().selection?.kind).toBe('tree');
    doubleTap(store, surface, { x: 100, y: 100 });
    expect(store.getState().camera.zoom).toBeCloseTo(whole.zoom);
    expect(store.getState().selection?.kind).toBe('tree');
  });

  it('goes to a tree that stands over the bed it brought close before', () => {
    const { store, surface } = show({
      layout: layoutWith({
        beds: [{ shape: { type: 'rect', x: 0, y: 0, w: 600, h: 200 } }],
        trees: [{ x: 100, y: 100, canopyRadiusCm: 90 }],
      }),
    });
    doubleTap(store, surface, { x: 400, y: 100 });
    expect(store.getState().selection?.kind).toBe('bed');
    const { zoom } = store.getState().camera;
    act(() => store.getState().select(null));
    doubleTap(store, surface, { x: 100, y: 100 });
    expect(store.getState().selection?.kind).toBe('tree');
    expect(store.getState().camera.zoom).toBeGreaterThan(zoom);
  });

  it('zooms to what the first tap selected, even when a sheet has moved the map since', () => {
    const { store, surface } = show();
    act(() => store.getState().zoomBy(3));
    act(() => store.getState().reveal({ type: 'rect', x: 0, y: 300, w: 300, h: 120 }));
    const at = store.getState().toScreen({ x: 150, y: 360 });
    clock += 1000;
    point(surface, 'pointerdown', at);
    point(surface, 'pointerup', at);
    expect(store.getState().selection).toEqual({ kind: 'bed', id: 'bed-0' });
    act(() => store.getState().panBy(-300 * store.getState().camera.zoom, 0));
    expect(store.getState().toWorld(at).x).toBeGreaterThan(300); // no longer over the bed
    point(surface, 'pointerdown', at);
    point(surface, 'pointerup', at);
    expect(store.getState().toWorld({ x: 195, y: 300 }).x).toBeCloseTo(150);
  });

  it('a tap on a moving map does not leave it halfway', () => {
    delete document.documentElement.dataset.calm;
    vi.useFakeTimers({
      toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'setTimeout'],
    });
    const { store, surface } = show();
    const { zoom } = store.getState().camera;
    const onScreen = () => {
      const { toScreen } = store.getState();
      return (toScreen({ x: 100, y: 0 }).x - toScreen({ x: 0, y: 0 }).x) / 100;
    };
    const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms));
    act(() => store.getState().zoomBy(3));
    wait(400);
    expect(onScreen()).toBeCloseTo(zoom * 3);
    act(() => store.getState().fit());
    wait(80);
    expect(onScreen()).toBeGreaterThan(zoom * 1.05);
    tap(store, surface, { x: 1200, y: 600 });
    wait(400);
    expect(onScreen()).toBeCloseTo(zoom);
    expect(store.getState().placedBy).toBe('nobody');
  });

  it('a click straight after the wheel keeps what the wheel did', () => {
    const { store, surface } = show();
    const { zoom } = store.getState().camera;
    fireEvent.wheel(surface, { deltaY: -400, clientX: 195, clientY: 300 });
    expect(store.getState().camera.zoom).toBeCloseTo(zoom); // the wheel may not be done yet
    tap(store, surface, { x: 1200, y: 600 });
    expect(store.getState().camera.zoom).toBeGreaterThan(zoom * 1.5);
  });

  it('a click in the middle of a swipe on a trackpad does not turn the rest into a zoom', () => {
    vi.useFakeTimers();
    const { store, surface } = show();
    act(() => store.getState().zoomBy(3));
    const before = store.getState().camera;
    const scroll = (deltaY: number, ms: number) => {
      clock += ms;
      const step = new WheelEvent('wheel', { deltaY, clientX: 195, clientY: 300, bubbles: true });
      Object.defineProperty(step, 'timeStamp', { value: clock });
      act(() => void surface.dispatchEvent(step));
    };
    const rest = () => act(() => void vi.advanceTimersByTime(500));
    // A swipe starts small and soon takes steps as large as those of a mouse wheel.
    scroll(6, 1000);
    scroll(30, 16);
    point(surface, 'pointerdown', { x: 195, y: 300 });
    scroll(70, 16);
    point(surface, 'pointerup', { x: 195, y: 300 });
    scroll(60, 16);
    rest();
    expect(store.getState().camera.zoom).toBe(before.zoom);
    expect(store.getState().camera.y).toBeCloseTo(before.y + 166 / before.zoom);
    // After a rest, a large first step is a mouse wheel.
    scroll(-120, 1000);
    rest();
    expect(store.getState().camera.zoom).toBeGreaterThan(before.zoom);
  });

  it('offers quick actions on a long press', () => {
    vi.useFakeTimers();
    const onLongPress = vi.fn();
    const { store, surface } = show({ onLongPress });
    const at = store.getState().toScreen({ x: 150, y: 360 });
    point(surface, 'pointerdown', at);
    act(() => void vi.advanceTimersByTime(LONG_PRESS_MS + 10));
    point(surface, 'pointerup', at);
    expect(onLongPress).toHaveBeenCalledExactlyOnceWith(
      { kind: 'bed', id: 'bed-0' },
      expect.objectContaining({ x: at.x }),
    );
    // Selecting would open the sheet as well, and it would take the focus from the menu.
    expect(store.getState().selection).toBeNull();

    // The browser would turn the lift into a click, which closes the menu again.
    const lift = new Event('touchend', { cancelable: true });
    surface.dispatchEvent(lift);
    expect(lift.defaultPrevented).toBe(true);
    tap(store, surface, { x: 150, y: 360 });
    const next = new Event('touchend', { cancelable: true });
    surface.dispatchEvent(next);
    expect(next.defaultPrevented).toBe(false);
  });

  it('knows a long press by its length when the finger lifts before the timer has its turn', () => {
    vi.useFakeTimers();
    const onLongPress = vi.fn();
    const { store, surface } = show({ onLongPress });
    const at = store.getState().toScreen({ x: 150, y: 360 });
    const press = (ms: number) => {
      point(surface, 'pointerdown', at);
      clock += ms;
      point(surface, 'pointerup', at);
    };
    press(LONG_PRESS_MS);
    expect(onLongPress).toHaveBeenCalledOnce();
    expect(store.getState().selection).toBeNull();
    act(() => void vi.advanceTimersByTime(LONG_PRESS_MS + 10));
    expect(onLongPress).toHaveBeenCalledOnce();
    press(LONG_PRESS_MS - 100);
    expect(onLongPress).toHaveBeenCalledOnce();
    expect(store.getState().selection).toEqual({ kind: 'bed', id: 'bed-0' });
  });

  it('leaves the quick actions out while a tool is on', () => {
    vi.useFakeTimers();
    const onLongPress = vi.fn();
    const { store, surface } = show({ onLongPress });
    act(() => store.getState().setTool('sketch'));
    const at = store.getState().toScreen({ x: 150, y: 360 });
    point(surface, 'pointerdown', at);
    act(() => void vi.advanceTimersByTime(LONG_PRESS_MS + 10));
    point(surface, 'pointerup', at);
    expect(onLongPress).not.toHaveBeenCalled();
  });

  it('gives a key to the tool that is on, as a tap in the middle of the thing', () => {
    const onTap = vi.fn<NonNullable<MapTool['onTap']>>(({ hits }) => hits[0]?.id === 'bed-0');
    const tool: MapTool = {
      id: 'sketch',
      order: 1,
      isActive: ({ toolId }) => toolId === 'sketch',
      onTap,
    };
    const { store } = show({ tools: [tool] });
    const press = (name: RegExp) =>
      fireEvent.keyDown(screen.getByRole('button', { name }), { key: 'Enter' });
    press(/^Bed 1/);
    expect(onTap).not.toHaveBeenCalled();
    act(() => {
      store.getState().select(null);
      store.getState().setTool('sketch');
    });
    press(/^Bed 1/);
    expect(onTap.mock.lastCall?.[0]).toMatchObject({
      world: { x: 150, y: 360 },
      hits: [{ kind: 'bed', id: 'bed-0' }],
      isByKey: true,
    });
    expect(store.getState().selection).toBeNull();
    // What the tool does not want is selected, as it is without one.
    press(/^Bed 2/);
    expect(store.getState().selection).toEqual({ kind: 'bed', id: 'bed-1' });
  });

  it('a thumb that rests on empty ground can still pan and pinch', () => {
    vi.useFakeTimers();
    const { store, surface } = show({ onLongPress: vi.fn() });
    const { camera } = store.getState();
    point(surface, 'pointerdown', { x: 200, y: 560 }, 1);
    act(() => void vi.advanceTimersByTime(LONG_PRESS_MS + 100));
    point(surface, 'pointerdown', { x: 250, y: 560 }, 2);
    point(surface, 'pointermove', { x: 350, y: 560 }, 2);
    clock += 500;
    point(surface, 'pointerup', { x: 350, y: 560 }, 2);
    point(surface, 'pointerup', { x: 200, y: 560 }, 1);
    expect(store.getState().camera.zoom).toBeGreaterThan(camera.zoom * 2);
  });

  it('keeps the selection in view when the map changes size', () => {
    const { store } = show();
    act(() => {
      store.getState().zoomBy(4);
      store.getState().select({ kind: 'bed', id: 'bed-1' });
    });
    const right = () => store.getState().toScreen({ x: 700, y: 360 }).x;
    expect(right()).toBeLessThan(390);
    act(() => store.getState().setViewport(330, 600));
    expect(right()).toBeLessThan(330);
  });

  it('offers paths to a keyboard only in Edit mode', () => {
    const { store } = show();
    expect(screen.queryByRole('button', { name: 'Bark path' })).toBeNull();
    act(() => store.getState().setMode('edit'));
    expect(screen.getByRole('button', { name: 'Bark path' })).toBeDefined();
  });

  it('draws what sources say, joined, and in words', () => {
    const plants = {
      plants: [plantsOf({ bedId: 'bed-0' })],
      beds: { 'bed-0': { spoken: ['manured'] } },
    };
    const water = { beds: { 'bed-0': { needsWater: 'soon' as const, spoken: ['shaded'] } } };
    const sources: MapSource[] = [
      { id: 'water', order: 20, useLooks: () => water },
      { id: 'plants', order: 10, useLooks: () => plants },
    ];
    const { store, container } = show({ sources });
    const name = 'Bed 1, Leek, water soon, manured, shaded';
    expect(screen.getByRole('button', { name })).toBeDefined();
    expect(container.querySelectorAll('[data-water]')).toHaveLength(1);
    // The mark is there without the name, which comes when it is asked for.
    const plate = () => container.querySelector('[data-water=soon]')?.textContent;
    expect(plate()).toBe('');
    act(() => store.getState().setNames(true));
    expect(plate()).toBe('1');

    // Rows from afar, and every plant once it is large enough to be seen.
    const drawn = () => container.querySelector('[data-plants]')?.getAttribute('data-plants');
    expect(drawn()).toBe('drills');
    act(() => store.getState().zoomBy(4));
    expect(drawn()).toBe('glyphs');
  });

  it('says what a source knows of a structure after its name', () => {
    const shape = { type: 'circle', cx: 800, cy: 100, r: 34 } as const;
    const withButt = layoutWith({ structures: [{ kind: 'waterbutt', name: 'Water butt', shape }] });
    const looks = { structures: { 'structure-0': { spoken: ['half full'] } } };
    show({ layout: withButt, sources: [{ id: 'butts', order: 1, useLooks: () => looks }] });
    expect(screen.getByRole('button', { name: 'Water butt, half full' })).toBeDefined();
  });

  it('says what a layer has written on a plate', () => {
    const counts: MapLayer = {
      id: 'sun',
      order: 1,
      label: 'Sun',
      useNodes: ({ nodes }) =>
        nodes.flatMap((node) =>
          node.key === 'bed:bed-0:label' && node.type === 'label'
            ? { ...node, text: '5 h', spoken: 'about 5 hours of sun' }
            : [],
        ),
    };
    const { store } = show({ layers: [counts] });
    act(() => store.getState().setLayer('sun'));
    const name = 'Bed 1, empty, about 5 hours of sun';
    expect(screen.getByRole('button', { name })).toBeDefined();
    expect(screen.getByRole('button', { name: 'Bed 2, empty' })).toBeDefined();
    act(() => store.getState().setLayer(null));
    expect(screen.queryByRole('button', { name })).toBeNull();
  });

  it('draws what is only planned in dashes, from afar and close by', () => {
    const positions = [50, 110, 170].map((x) => ({ x, y: 60, row: 0 }));
    const leeks = plantsOf({ bedId: 'bed-0', planned: true, plantCm: 40, positions });
    const planned = { plants: [leeks] };
    const { store, container } = show({
      sources: [{ id: 'plan', order: 1, useLooks: () => planned }],
    });
    const drawn = () => container.querySelector('[data-plants]')?.getAttribute('data-plants');
    expect(drawn()).toBe('planned-drills');
    act(() => store.getState().zoomBy(4));
    expect(drawn()).toBe('planned');
    expect(screen.getByRole('button', { name: 'Bed 1, empty, Leek' })).toBeDefined();
  });

  it('puts pegs at the corners of what is selected, but not where Edit mode has its handles', () => {
    const { store, container } = show();
    const pegs = () => container.querySelector('.map-peg')?.getAttribute('d')?.match(/M/g);
    act(() => store.getState().select({ kind: 'bed', id: 'bed-0' }));
    expect(pegs()).toHaveLength(4);
    act(() => store.getState().select({ kind: 'tree', id: 'tree-0' }));
    expect(pegs()).toHaveLength(1);
    act(() => store.getState().setMode('edit'));
    expect(screen.getByTestId('map-selection')).toBeDefined();
    expect(pegs()).toBeUndefined();
  });

  it('keeps every shadow on the plot, and on the same side however the map is turned', () => {
    const { store, container } = show({ layout: layoutWith({ beds: [{ edging: 'timber' }] }) });
    const shadow = () => container.querySelector('g[clip-path] > path[transform]');
    expect(shadow()?.getAttribute('transform')).toBe('translate(7 9)');
    act(() => store.getState().setTurn(90));
    // Seven to the right and nine down on the screen are nine along and seven back on the plot.
    expect(shadow()?.getAttribute('transform')).toBe('translate(9 -7)');
    const clip = container.querySelector('clipPath');
    expect(shadow()?.parentElement?.getAttribute('clip-path')).toBe(`url(#${clip?.id})`);
  });
});

const Handle = () => <circle data-testid="handle" r={5} />;
const Hint = () => <p>Drag a bed</p>;

describe('plug-ins from outside src/map', () => {
  it('a layer gives the beds its own colours, without the crops, while it is on', () => {
    const plants = { plants: [plantsOf({ bedId: 'bed-0' })] };
    const layer: MapLayer = {
      id: 'wet',
      order: 1,
      label: 'Wet beds',
      useNodes: (scene) => scene.layout.beds.map((bed) => paintBed(bed, 'var(--moist-wet)')),
    };
    const { store, container } = show({
      layers: [layer, { ...layer, id: 'gaps', crops: 'rows' }],
      sources: [{ id: 'plants', order: 1, useLooks: () => plants }],
    });
    const wet = () => container.querySelectorAll('[fill="var(--moist-wet)"]').length;
    const soil = () => container.querySelectorAll('[fill="var(--map-soil)"]').length;
    const plantings = () => container.querySelectorAll('[data-plants]').length;
    expect([wet(), soil(), plantings()]).toEqual([0, 2, 1]);
    act(() => store.getState().setLayer('wet'));
    expect([wet(), soil(), plantings()]).toEqual([2, 0, 0]);
    // Edit mode shows the plan itself: the key to the colours is not on the screen there.
    act(() => store.getState().setMode('edit'));
    expect([wet(), soil(), plantings()]).toEqual([0, 2, 1]);
    act(() => store.getState().setMode('view'));
    expect([wet(), soil(), plantings()]).toEqual([2, 0, 0]);
    act(() => store.getState().setLayer('gaps'));
    expect([wet(), soil(), plantings()]).toEqual([2, 0, 1]);
    act(() => store.getState().setLayer(null));
    expect([wet(), soil(), plantings()]).toEqual([0, 2, 1]);
  });

  it('a layer adds to the drawing while it is on', () => {
    const layer: MapLayer = {
      id: 'dry',
      order: 1,
      label: 'Dry beds',
      useNodes: (scene) =>
        scene.layout.beds.map((bed) => ({
          key: `dry:${bed.id}`,
          band: 'overlay',
          type: 'shape',
          shape: bed.shape,
          fill: 'var(--amber)',
          className: 'dry-bed',
        })),
    };
    const { store, container } = show({ layers: [layer] });
    const drawn = () => container.querySelectorAll('.dry-bed').length;
    expect(drawn()).toBe(0);
    act(() => store.getState().setLayer('dry'));
    expect(drawn()).toBe(2);
    act(() => store.getState().setLayer(null));
    expect(drawn()).toBe(0);
  });

  function tool(over: Partial<MapTool> = {}) {
    const seen: string[] = [];
    const drag: MapTool = {
      id: 'drag',
      order: 1,
      isActive: (s) => s.toolId === 'drag',
      onPointer(event, ctx) {
        seen.push(event.dragging ? `${event.type} dragging` : event.type);
        if (event.type === 'down') return ctx.hitTest(event.world).some((h) => h.kind === 'bed');
        if (event.type === 'move' && event.dragging) {
          ctx.setDraft('bed-0', { type: 'rect', x: 50, y: 300, w: 300, h: 120 });
        }
        return true;
      },
      WorldOverlay: Handle,
      ScreenOverlay: Hint,
      ...over,
    };
    return { seen, tools: [drag] };
  }

  it('a tool takes a finger, and the map keeps still', () => {
    const { seen, tools } = tool();
    const { store, surface } = show({ tools });
    expect(screen.queryByText('Drag a bed')).toBeNull();
    act(() => store.getState().setTool('drag'));
    expect(screen.getByText('Drag a bed')).toBeDefined();
    expect(screen.getByTestId('handle')).toBeDefined();

    const { camera } = store.getState();
    const at = store.getState().toScreen({ x: 150, y: 360 });
    point(surface, 'pointerdown', at);
    point(surface, 'pointermove', { x: at.x + 40, y: at.y });
    point(surface, 'pointerup', { x: at.x + 40, y: at.y });
    expect(seen).toEqual(['down', 'move dragging', 'up dragging']);
    expect(store.getState().camera).toEqual(camera);
    expect(store.getState().selection).toBeNull();
    expect(store.getState().drafts['bed-0']).toMatchObject({ x: 50 });
  });

  it('waits for the finger with showing what a sheet has covered', () => {
    const { tools } = tool();
    const { store, surface } = show({ tools });
    act(() => {
      store.getState().setTool('drag');
      store.getState().zoomBy(2);
      store.getState().select({ kind: 'bed', id: 'bed-0' });
    });
    const { camera } = store.getState();
    const at = store.getState().toScreen({ x: 150, y: 360 });
    const cover = (bottom: number) =>
      act(() => store.getState().setInsets('sheet', { bottom }, null));
    point(surface, 'pointerdown', at);
    cover(300);
    expect(store.getState().camera).toEqual(camera);
    act(() => point(surface, 'pointerup', at));
    const { y, zoom } = store.getState().camera;
    expect(y).toBeGreaterThan(camera.y);
    expect(zoom).toBe(camera.zoom);

    // Two fingers move the map, so it goes nowhere by itself.
    const shown = store.getState().camera;
    const now = store.getState().toScreen({ x: 150, y: 360 });
    point(surface, 'pointerdown', now, 1);
    cover(400);
    act(() => point(surface, 'pointerdown', { x: now.x + 50, y: now.y }, 2));
    expect(store.getState().camera).toEqual(shown);
  });

  it('a taken finger that does not drag is still a tap', () => {
    const { tools } = tool();
    const { store, surface } = show({ tools });
    act(() => store.getState().setTool('drag'));
    tap(store, surface, { x: 150, y: 360 });
    expect(store.getState().selection).toEqual({ kind: 'bed', id: 'bed-0' });
  });

  it('a second finger takes the drag back for a pinch', () => {
    const { seen, tools } = tool();
    const { store, surface } = show({ tools });
    act(() => store.getState().setTool('drag'));
    const { zoom } = store.getState().camera;
    const at = store.getState().toScreen({ x: 150, y: 360 });
    point(surface, 'pointerdown', at, 1);
    point(surface, 'pointerdown', { x: at.x + 50, y: at.y }, 2);
    expect(seen).toEqual(['down', 'cancel']);
    point(surface, 'pointermove', { x: at.x + 150, y: at.y }, 2);
    clock += 500;
    point(surface, 'pointerup', { x: at.x + 150, y: at.y }, 2);
    point(surface, 'pointerup', at, 1);
    expect(store.getState().camera.zoom).toBeGreaterThan(zoom * 2);
  });

  it('a finger that rests before it drags is still a drag, unless the tool wants a long press', () => {
    vi.useFakeTimers();
    const rest = (over: Partial<MapTool>) => {
      const { seen, tools } = tool(over);
      const { store, surface, unmount } = show({ tools });
      act(() => store.getState().setTool('drag'));
      const at = store.getState().toScreen({ x: 150, y: 360 });
      point(surface, 'pointerdown', at);
      act(() => void vi.advanceTimersByTime(LONG_PRESS_MS + 10));
      point(surface, 'pointermove', { x: at.x + 40, y: at.y });
      point(surface, 'pointerup', { x: at.x + 40, y: at.y });
      unmount();
      return seen;
    };
    expect(rest({})).toEqual(['down', 'move dragging', 'up dragging']);
    expect(rest({ onLongPress: () => true })).toEqual(['down', 'cancel']);
  });

  it('a tool can use taps and keys itself, quick ones too', () => {
    const onTap = vi.fn(() => true);
    const onKey = vi.fn((e: KeyboardEvent) => e.key === 'ArrowLeft');
    const { store, surface } = show({
      tools: [{ id: 't', order: 1, isActive: () => true, onTap, onKey }],
    });
    const { camera } = store.getState();
    tap(store, surface, { x: 150, y: 360 });
    clock -= 1000; // the second follows at once
    tap(store, surface, { x: 150, y: 360 });
    expect(onTap).toHaveBeenCalledTimes(2);
    expect(store.getState().selection).toBeNull();
    fireEvent.keyDown(surface, { key: 'ArrowLeft' });
    expect(store.getState().camera).toBe(camera);
    fireEvent.keyDown(surface, { key: '+' });
    expect(store.getState().camera).not.toBe(camera);
  });

  it('a tool can find what a layer has drawn', () => {
    const pin: SceneNode = {
      key: 'pin',
      band: 'badges',
      type: 'mark',
      at: { x: 0, y: 0 },
      content: null,
    };
    const onTap = vi.fn((_: MapTap, { scene }: MapToolContext) =>
      scene.nodes.some(({ key }) => key === 'pin'),
    );
    const { store, surface } = show({
      layers: [{ id: 'pins', order: 1, label: 'Pins', kind: 'always', useNodes: () => [pin] }],
      tools: [{ id: 't', order: 1, isActive: () => true, onTap }],
    });
    tap(store, surface, { x: 150, y: 360 });
    expect(onTap).toHaveReturnedWith(true);
  });

  describe('a draft that has been saved', () => {
    const moved = { type: 'rect', x: 50, y: 300, w: 300, h: 120 } as const;
    const withShape = (shape: typeof moved) => ({
      ...layout,
      beds: layout.beds.map((bed, i) => (i === 0 ? { ...bed, shape } : bed)),
    });
    const drawn = () => {
      const { store, rerender } = show();
      const pass = (next: typeof layout) =>
        rerender(<PlotMap layout={next} today="2027-07-12" store={store} />);
      act(() => store.getState().setDraft('bed-0', moved));
      return { store, pass, drafts: () => store.getState().drafts };
    };

    it('goes when the stored layout has its shape, so that nothing jumps back', () => {
      const { store, pass, drafts } = drawn();
      act(() => store.getState().settleDraft('bed-0'));
      expect(drafts()).toEqual({ 'bed-0': moved });
      pass(withShape({ ...moved }));
      expect(drafts()).toEqual({});
    });

    it('goes at once when that layout came first', () => {
      const { store, pass, drafts } = drawn();
      pass(withShape({ ...moved }));
      expect(drafts()).toEqual({ 'bed-0': moved });
      act(() => store.getState().settleDraft('bed-0'));
      expect(drafts()).toEqual({});
    });

    it('does not hide what was done to the layout since', () => {
      const { store, pass, drafts } = drawn();
      act(() => store.getState().settleDraft('bed-0'));
      pass({ ...layout }); // saved and undone before the map heard of either
      expect(drafts()).toEqual({});
    });

    it('stays when it has been drawn further', () => {
      const { store, pass, drafts } = drawn();
      act(() => store.getState().settleDraft('bed-0'));
      const further = { ...moved, x: 90 };
      act(() => store.getState().setDraft('bed-0', further));
      pass(withShape({ ...moved }));
      expect(drafts()).toEqual({ 'bed-0': further });
    });
  });
});
