import { describe, expect, it } from 'vitest';
import { type Camera, screenToWorld, type Vec } from '../domain/geometry';
import {
  flingTarget,
  type GestureEvent,
  type GestureIntent,
  type GestureState,
  reduceGesture,
  startGesture,
} from './gestures';

const limits = { min: 0.1, max: 4 };
const start: Camera = { x: 100, y: 50, zoom: 0.5 };

/** Plays a list of events and collects the intents. */
function play(events: GestureEvent[], from: GestureState = startGesture(start)) {
  let state = from;
  const intents: GestureIntent[] = [];
  for (const event of events) {
    const result = reduceGesture(state, event, limits);
    state = result.state;
    intents.push(...result.intents);
  }
  return { state, camera: state.camera, intents, types: intents.map((i) => i.type) };
}

const finger = (id: number) => {
  const event =
    (type: 'down' | 'move' | 'up' | 'cancel') =>
    (x: number, y: number, t: number): GestureEvent => ({ type, id, at: { x, y }, t });
  return { down: event('down'), move: event('move'), up: event('up'), cancel: event('cancel') };
};
const a = finger(1);
const b = finger(2);
const c = finger(3);

function expectUnder(camera: Camera, at: Vec, world: Vec) {
  const now = screenToWorld(camera, at);
  expect(now.x).toBeCloseTo(world.x);
  expect(now.y).toBeCloseTo(world.y);
}

describe('one finger', () => {
  it('taps when it lifts where it landed', () => {
    const { intents, camera } = play([a.down(80, 90, 0), a.move(83, 92, 40), a.up(83, 92, 80)]);
    expect(intents).toEqual([{ type: 'tap', at: { x: 83, y: 92 } }]);
    expect(camera).toEqual(start);
  });

  it('pans, keeping the plot under the finger, and settles when it stops before lifting', () => {
    const { camera, types } = play([
      a.down(80, 90, 0),
      a.move(100, 90, 16),
      a.move(140, 60, 32),
      a.move(180, 40, 48),
      a.up(180, 40, 400),
    ]);
    // Panning starts once past the slop, at 100,90, so nothing jumps.
    expectUnder(camera, { x: 180, y: 40 }, screenToWorld(start, { x: 100, y: 90 }));
    expect(camera.zoom).toBe(start.zoom);
    expect(types).toEqual(['settle']);
  });

  it('flings on when it lifts while moving', () => {
    const { intents, camera } = play([
      a.down(300, 100, 0),
      a.move(280, 100, 16),
      a.move(260, 100, 32),
      a.move(240, 100, 48),
      a.up(224, 100, 64),
    ]);
    const [fling] = intents;
    expect(fling).toMatchObject({ type: 'fling' });
    const { velocity } = fling as Extract<GestureIntent, { type: 'fling' }>;
    expect(velocity.x).toBeLessThan(-1);
    expect(velocity.y).toBe(0);
    // Dragging left shows more of what is to the right.
    expect(flingTarget(camera, velocity).x).toBeGreaterThan(camera.x);
  });

  it('does nothing when the system takes the finger away', () => {
    expect(play([a.down(10, 10, 0), a.cancel(10, 10, 50)]).types).toEqual([]);
    const pan = play([a.down(10, 10, 0), a.move(40, 10, 16), a.cancel(70, 10, 32)]);
    expect(pan.types).toEqual(['settle']);
  });

  it('is ignored until it lifts once it has been used as a long press', () => {
    const { types, camera, state } = play([
      a.down(50, 60, 0),
      { type: 'used' },
      a.move(150, 60, 600),
      a.up(150, 60, 700),
      ...[a.down(50, 60, 800), a.up(50, 60, 850)],
    ]);
    expect(types).toEqual(['tap']); // and not a double tap
    expect(camera).toEqual(start);
    expect(state.phase.kind).toBe('idle');
  });

  it('can rest for as long as it likes before it drags or lifts', () => {
    const { camera } = play([a.down(50, 60, 0), a.move(70, 60, 2000), a.move(90, 60, 2016)]);
    expect(camera.x).toBeCloseTo(start.x - 20 / start.zoom);
    expect(play([a.down(50, 60, 0), a.up(52, 60, 2000)]).types).toEqual(['tap']);
  });
});

describe('two taps', () => {
  const tapAt = (x: number, y: number, t: number) => [a.down(x, y, t), a.up(x, y, t + 60)];

  it('are a tap and then a double tap', () => {
    const { types, state } = play([...tapAt(80, 80, 0), ...tapAt(84, 78, 180)]);
    expect(types).toEqual(['tap', 'double-tap']);
    // A third tap starts again.
    expect(play(tapAt(84, 78, 320), state).types).toEqual(['tap']);
  });

  it('are two single taps when slow or far apart', () => {
    expect(play([...tapAt(80, 80, 0), ...tapAt(80, 80, 500)]).types).toEqual(['tap', 'tap']);
    expect(play([...tapAt(80, 80, 0), ...tapAt(200, 80, 180)]).types).toEqual(['tap', 'tap']);
  });

  it('zoom with one hand when the second one drags', () => {
    const about = { x: 80, y: 80 };
    const held = screenToWorld(start, about);
    const down = play([...tapAt(80, 80, 0), a.down(80, 80, 180), a.move(80, 100, 200)]).state;
    const closer = play([a.move(80, 200, 260)], down);
    expect(closer.camera.zoom).toBeGreaterThan(start.zoom * 2);
    expectUnder(closer.camera, about, held);
    const further = play([a.move(80, 40, 300)], closer.state);
    expect(further.camera.zoom).toBeLessThan(start.zoom);
    expectUnder(further.camera, about, held);
    expect(play([a.up(80, 40, 320)], further.state).types).toEqual(['settle']);
  });
});

describe('two fingers', () => {
  it('pinch about their midpoint and carry the map with them', () => {
    const before = screenToWorld(start, { x: 150, y: 100 });
    const { camera, types } = play([
      a.down(100, 100, 0),
      b.down(200, 100, 20),
      a.move(80, 150, 40),
      b.move(280, 150, 40),
      a.up(80, 150, 60),
      b.up(280, 150, 300),
    ]);
    expect(camera.zoom).toBeCloseTo(1); // twice as far apart
    expectUnder(camera, { x: 180, y: 150 }, before);
    expect(types).toEqual(['settle']);
  });

  it('never tap, however briefly they touch', () => {
    const { types } = play([
      a.down(100, 100, 0),
      b.down(200, 100, 10),
      b.up(200, 100, 50),
      a.up(100, 100, 60),
    ]);
    expect(types).not.toContain('tap');
  });

  it('stay within the zoom limits', () => {
    const wide = play([a.down(149, 100, 0), b.down(151, 100, 0), a.move(0, 100, 20)]);
    expect(wide.camera.zoom).toBe(limits.max);
    const narrow = play([a.down(0, 100, 0), b.down(300, 100, 0), a.move(299, 100, 20)]);
    expect(narrow.camera.zoom).toBe(limits.min);
  });

  it('go on as a pan when one lifts, without a jump', () => {
    const pinched = play([
      a.down(100, 100, 0),
      b.down(200, 100, 20),
      b.move(300, 100, 40),
      a.up(100, 100, 60),
    ]);
    const held = screenToWorld(pinched.camera, { x: 300, y: 100 });
    const panned = play([b.move(250, 130, 80)], pinched.state);
    expect(panned.camera.zoom).toBe(pinched.camera.zoom);
    expectUnder(panned.camera, { x: 250, y: 130 }, held);
  });

  it('ignore a third', () => {
    const two = play([a.down(100, 100, 0), b.down(200, 100, 20)]);
    const three = play([c.down(10, 10, 30), c.move(300, 300, 40), c.up(300, 300, 50)], two.state);
    expect(three.camera).toEqual(two.camera);
    expect(three.types).toEqual([]);
  });
});

describe('wheel', () => {
  const at = { x: 60, y: 70 };

  it('zooms about the pointer', () => {
    const held = screenToWorld(start, at);
    const { camera } = play([{ type: 'zoom', at, factor: 1.3 }]);
    expect(camera.zoom).toBeGreaterThan(start.zoom);
    expectUnder(camera, at, held);
  });

  it('pans on a trackpad', () => {
    const { camera } = play([{ type: 'scroll', dx: 10, dy: 20 }]);
    expect(camera).toEqual({ x: 120, y: 90, zoom: 0.5 });
  });
});
