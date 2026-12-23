/**
 * The map's touch language as a pure reducer: pointer and wheel events in, a camera and intents
 * out. No DOM and no clock; every event carries its own time.
 *
 * One finger pans, two fingers pinch about their midpoint, a tap selects, a double tap zooms, and a
 * double tap that drags zooms with one hand. The caller times long presses, because only it knows
 * whether there is anything to do with one: a thumb that just rests can still drag afterwards.
 */
import {
  applyPinch,
  type Camera,
  panBy,
  type Vec,
  type ZoomLimits,
  zoomAt,
} from '../domain/geometry';

export const TAP_SLOP_PX = 8;
export const LONG_PRESS_MS = 500;
const DOUBLE_TAP_MS = 300;
const DOUBLE_TAP_PX = 40;
/** How far a one-handed zoom drags for each factor of e. */
const ZOOM_DRAG_PX = 110;
/** Only the last moments of a drag count towards its speed. */
const TRAIL_MS = 90;
const MIN_FLING_PX_PER_MS = 0.25;

interface Finger {
  id: number;
  at: Vec;
}

type Phase =
  | { kind: 'idle' }
  /** One finger is down and has not moved: may become a tap or a drag. */
  | { kind: 'press'; start: Vec; again: boolean }
  | { kind: 'pan'; trail: { at: Vec; t: number }[] }
  | { kind: 'pinch' }
  | { kind: 'zoom-drag'; about: Vec; fromY: number; from: Camera }
  /** Finished, but fingers are still down: ignore them until they lift. */
  | { kind: 'spent' };

export interface GestureState {
  camera: Camera;
  fingers: readonly Finger[];
  phase: Phase;
  lastTap: { at: Vec; t: number } | null;
}

export type GestureEvent =
  | { type: 'down' | 'move' | 'up' | 'cancel'; id: number; at: Vec; t: number }
  /** The press has been used as a long press, so what is left of it does nothing. */
  | { type: 'used' }
  /** From a wheel or trackpad. */
  | { type: 'scroll'; dx: number; dy: number }
  | { type: 'zoom'; at: Vec; factor: number };

export type GestureIntent =
  | { type: 'tap'; at: Vec }
  | { type: 'double-tap'; at: Vec }
  /** The camera should glide on; velocity is in pixels per millisecond. */
  | { type: 'fling'; velocity: Vec }
  /** The camera has stopped moving under the fingers. */
  | { type: 'settle' };

export interface GestureResult {
  state: GestureState;
  intents: readonly GestureIntent[];
}

export const startGesture = (camera: Camera): GestureState => ({
  camera,
  fingers: [],
  phase: { kind: 'idle' },
  lastTap: null,
});

const distance = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y);

export function reduceGesture(
  state: GestureState,
  event: GestureEvent,
  limits: ZoomLimits,
): GestureResult {
  switch (event.type) {
    case 'down':
      return { state: fingerDown(state, event), intents: [] };
    case 'move':
      return { state: fingerMove(state, event, limits), intents: [] };
    case 'up':
    case 'cancel':
      return fingerGone(state, event);
    case 'used':
      return { state: { ...state, phase: { kind: 'spent' }, lastTap: null }, intents: [] };
    case 'scroll':
      return {
        state: { ...state, camera: panBy(state.camera, -event.dx, -event.dy) },
        intents: [],
      };
    case 'zoom':
      return {
        state: { ...state, camera: zoomAt(state.camera, event.at, event.factor, limits) },
        intents: [],
      };
  }
}

type FingerEvent = Extract<GestureEvent, { id: number }>;

function fingerDown(state: GestureState, { id, at, t }: FingerEvent): GestureState {
  const fingers = [...state.fingers.filter((f) => f.id !== id), { id, at }];
  if (fingers.length === 1) {
    const { lastTap } = state;
    const again =
      lastTap !== null &&
      t - lastTap.t <= DOUBLE_TAP_MS &&
      distance(at, lastTap.at) <= DOUBLE_TAP_PX;
    return { ...state, fingers, phase: { kind: 'press', start: at, again } };
  }
  if (fingers.length === 2 && state.phase.kind !== 'spent') {
    return { ...state, fingers, phase: { kind: 'pinch' }, lastTap: null };
  }
  return { ...state, fingers }; // a third finger changes nothing
}

function fingerMove(
  state: GestureState,
  { id, at, t }: FingerEvent,
  limits: ZoomLimits,
): GestureState {
  const before = state.fingers.find((f) => f.id === id);
  if (!before) return state;
  const fingers = state.fingers.map((f) => (f.id === id ? { id, at } : f));
  const moved = { ...state, fingers };
  const { phase, camera } = state;

  switch (phase.kind) {
    case 'press': {
      if (distance(at, phase.start) <= TAP_SLOP_PX) return moved;
      if (phase.again) {
        return {
          ...moved,
          lastTap: null,
          phase: { kind: 'zoom-drag', about: phase.start, fromY: at.y, from: camera },
        };
      }
      // Start from here, not from where the finger went down, so the map does not jump.
      return { ...moved, lastTap: null, phase: { kind: 'pan', trail: [{ at, t }] } };
    }
    case 'pan': {
      const trail = [...phase.trail.filter((p) => t - p.t <= TRAIL_MS), { at, t }];
      return {
        ...moved,
        camera: panBy(camera, at.x - before.at.x, at.y - before.at.y),
        phase: { kind: 'pan', trail },
      };
    }
    case 'pinch': {
      const [a, b] = state.fingers;
      const [a2, b2] = fingers;
      if (!a || !b || !a2 || !b2) return moved;
      return { ...moved, camera: applyPinch(camera, [a.at, b.at], [a2.at, b2.at], limits) };
    }
    case 'zoom-drag': {
      const factor = Math.exp((at.y - phase.fromY) / ZOOM_DRAG_PX);
      return { ...moved, camera: zoomAt(phase.from, phase.about, factor, limits) };
    }
    default:
      return moved;
  }
}

function fingerGone(state: GestureState, { type, id, at, t }: FingerEvent): GestureResult {
  if (!state.fingers.some((f) => f.id === id)) return { state, intents: [] };
  const fingers = state.fingers.filter((f) => f.id !== id);
  const { phase } = state;

  if (fingers.length > 0) {
    // Lifting one finger of a pinch carries on as a pan with the other.
    const pinching = phase.kind === 'pinch' && fingers.length === 1;
    return {
      state: { ...state, fingers, phase: pinching ? { kind: 'pan', trail: [] } : phase },
      intents: [],
    };
  }

  const idle: GestureState = { ...state, fingers, phase: { kind: 'idle' } };
  switch (phase.kind) {
    case 'press':
      if (type === 'cancel') return { state: { ...idle, lastTap: null }, intents: [] };
      if (phase.again) {
        return { state: { ...idle, lastTap: null }, intents: [{ type: 'double-tap', at }] };
      }
      return { state: { ...idle, lastTap: { at, t } }, intents: [{ type: 'tap', at }] };
    case 'pan': {
      const velocity = type === 'cancel' ? null : speedOf(phase.trail, at, t);
      return {
        state: idle,
        intents: [velocity ? { type: 'fling', velocity } : { type: 'settle' }],
      };
    }
    case 'pinch':
    case 'zoom-drag':
      return { state: idle, intents: [{ type: 'settle' }] };
    default:
      return { state: idle, intents: [] };
  }
}

/** Null when the finger had stopped, or nearly so, before it lifted. */
function speedOf(trail: readonly { at: Vec; t: number }[], at: Vec, t: number): Vec | null {
  const first = trail.find((p) => t - p.t <= TRAIL_MS);
  if (!first || t - first.t < 8) return null;
  const velocity = {
    x: (at.x - first.at.x) / (t - first.t),
    y: (at.y - first.at.y) / (t - first.t),
  };
  return Math.hypot(velocity.x, velocity.y) >= MIN_FLING_PX_PER_MS ? velocity : null;
}

/** A fling starts at the finger's speed and dies away exponentially over this time. */
export const FLING_MS = 1200;
export const FLING_DECAY = 5;

/** Where a fling comes to rest: the distance that starting speed covers while it dies away. */
export function flingTarget(camera: Camera, velocity: Vec): Camera {
  const ms = FLING_MS / FLING_DECAY;
  return panBy(camera, velocity.x * ms, velocity.y * ms);
}
