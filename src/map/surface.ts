/**
 * Joins fingers, camera and picture. It listens to the map's element, runs the gesture reducer and
 * moves the picture without React, so that a gesture costs no rendering.
 *
 * The picture is painted a little larger than the screen, on its own compositor layer. While the
 * camera moves only that layer's CSS transform changes, which phones do without repainting. The
 * picture is painted afresh when the movement runs past the painted edge, and once more, sharp and
 * with text at the right size, when it ends.
 */
import { boundsOfPoints, type Camera, type Vec, worldToScreen, zoomAt } from '../domain/geometry';
import {
  FLING_DECAY,
  FLING_MS,
  flingTarget,
  type GestureEvent,
  type GestureIntent,
  type GestureState,
  LONG_PRESS_MS,
  reduceGesture,
  startGesture,
  TAP_SLOP_PX,
} from './gestures';
import type { MapStore, MapStoreState } from './store';
import type { MapPointer } from './types';
import { type Frame, keepOnPlot, turnedBox, turnPivot, zoomLimits } from './view';

/**
 * What the shell sends to the map when it has held a tap back (src/app/taps.ts): the second of two
 * quick ones, of which the first was on the map and brought something else to that place, such as
 * the sheet of a bed. A mouse event, for where it was.
 */
export const HELD_TAP = 'heldtap';

export interface SurfaceElements {
  /** Receives the touches. */
  root: HTMLElement;
  /** What the paper lies on. It swings round with it. */
  table: HTMLElement;
  /** The layer that is moved with CSS. */
  paper: HTMLElement;
  /** The group inside the SVG that holds the camera's transform when painted. */
  group: SVGGElement;
}

export interface SurfaceHandlers {
  /** Offers a finger to the tools. True from 'down' takes it. */
  toolPointer(event: MapPointer): boolean;
  tap(at: Vec): void;
  /**
   * The second of two quick taps. The first has already been a `tap`. `isHeld` when it came down on
   * what that one had brought over the map.
   */
  doubleTap(at: Vec, isHeld?: boolean): void;
  /** `isTaken` when a tool has the finger. True when something came of it. */
  longPress(at: Vec, isTaken: boolean): boolean;
  /**
   * The map has come to rest. When text and badges are not the right size for this zoom yet, draws
   * them again, calls `sharpen` once they are, and returns true. `isNew` while nobody has seen the
   * map yet, so that they are right in the first picture.
   */
  rest(zoom: number, isNew: boolean): boolean;
  /** The picture is at another place now, in every frame of a movement. */
  moved(camera: Camera): void;
}

/** How far the picture extends past each edge of the screen. */
export function overscan(width: number, height: number): number {
  return Math.round(Math.min(320, Math.max(width, height) * 0.35));
}

/** A picture stretched further than this is too soft to go on with, even while it moves. */
const MAX_STRETCH = 3;
/** Zooming out soon uncovers the edges, so the picture is then painted this much smaller. */
const AHEAD = 0.55;

const EASE_MS = 260;
/** How the plot goes round when it is turned, and the north point with it. */
export const SWING = { duration: 340, easing: 'cubic-bezier(0.3, 0, 0.2, 1)' };
const WHEEL_REST_MS = 140;
/** A notch of a mouse wheel is at least this many pixels; a swipe on a trackpad starts smaller. */
const WHEEL_NOTCH_PX = 50;
const ZOOM_PER_WHEEL_PX = 0.0025;

interface Tween {
  from: Camera;
  to: Camera;
  startedAt: number;
  isGlide: boolean;
}

interface TakenFinger {
  id: number;
  start: Vec;
  at: Vec;
  dragging: boolean;
}

export interface Surface {
  /** Paints at the current camera, for example after the element changed size. */
  repaint(): void;
  /** The same, unless the map is moving, which ends with a sharp picture anyway. */
  sharpen(): void;
  destroy(): void;
}

export function createSurface(
  { root, table, paper, group }: SurfaceElements,
  store: MapStore,
  handlers: SurfaceHandlers,
): Surface {
  let live: Camera = store.getState().camera;
  let painted: Camera = live;
  let gesture: GestureState = startGesture(live);
  let taken: TakenFinger | null = null;
  let tween: Tween | null = null;
  let frameRequest = 0;
  /** Nobody has seen this map yet. Whatever makes room for itself now does so at once. */
  let isNew = true;
  let firstPictures = requestAnimationFrame(() => {
    firstPictures = requestAnimationFrame(() => {
      isNew = false;
    });
  });
  let holdTimer = 0;
  let wheelTimer = 0;
  let lastWheelAt = Number.NEGATIVE_INFINITY;
  let isMouseWheel = false;
  /** The finger that is down has been used as a long press. */
  let isLongPress = false;
  /** When the finger came down that `holdTimer` is for. */
  let pressedAt = 0;

  const frame = (s: MapStoreState = store.getState()): Frame => ({
    plot: s.plot,
    turn: s.turn,
    viewport: s.viewport,
    insets: s.insets,
  });
  const pad = () => {
    const { width, height } = store.getState().viewport;
    return overscan(width, height);
  };
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  /** The system setting or the app's own Calm switch. */
  const isStill = () => reducedMotion.matches || document.documentElement.hasAttribute('data-calm');

  // ── Picture ────────────────────────────────────────────────────────────────

  function paint(camera: Camera) {
    const p = pad();
    painted = camera;
    group.setAttribute(
      'transform',
      `matrix(${camera.zoom} 0 0 ${camera.zoom} ${p - camera.x * camera.zoom} ${p - camera.y * camera.zoom})`,
    );
  }

  /** Moves the painted picture to where the camera is now. */
  function slide() {
    handlers.moved(live);
    if (isSameCamera(painted, live)) {
      paper.style.transform = 'none';
      return;
    }
    const scale = live.zoom / painted.zoom;
    const p = pad();
    // The paper's own corner is `p` outside the root, so scaling about it needs that taken out.
    const x = (painted.x - live.x) * live.zoom + p - p * scale;
    const y = (painted.y - live.y) * live.zoom + p - p * scale;
    paper.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${scale})`;
  }

  /** True while the painted picture still covers every part of the plot that is on screen. */
  function isCovered(): boolean {
    const scale = live.zoom / painted.zoom;
    if (scale > MAX_STRETCH) return false;
    const { plot, turn, viewport } = frame();
    const box = turnedBox(plot, turn, plot.extent);
    const p = pad();
    const onScreen = (camera: Camera) =>
      boundsOfPoints([
        worldToScreen(camera, box),
        worldToScreen(camera, { x: box.x + box.w, y: box.y + box.h }),
      ]);
    const plotNow = onScreen(live);
    // The painted area, as it is placed on the screen now.
    const left = (painted.x - live.x) * live.zoom - p * scale;
    const top = (painted.y - live.y) * live.zoom - p * scale;
    const right = left + (viewport.width + p * 2) * scale;
    const bottom = top + (viewport.height + p * 2) * scale;
    const slack = 1;
    return (
      left <= Math.max(0, plotNow.x) + slack &&
      top <= Math.max(0, plotNow.y) + slack &&
      right >= Math.min(viewport.width, plotNow.x + plotNow.w) - slack &&
      bottom >= Math.min(viewport.height, plotNow.y + plotNow.h) - slack
    );
  }

  /** While the map moves, the picture only moves with it, for as long as it covers the screen. */
  function show() {
    if (!isCovered()) {
      const f = frame();
      const middle = { x: f.viewport.width / 2, y: f.viewport.height / 2 };
      const isZoomingOut = live.zoom < painted.zoom;
      paint(isZoomingOut ? zoomAt(live, middle, AHEAD, zoomLimits(f)) : live);
    }
    slide();
  }

  function repaint() {
    paint(live);
    slide();
  }

  /** The map has stopped: sharp again, in one go with text at its new size. */
  function rest() {
    if (!isCovered()) paint(live);
    slide();
    if (!handlers.rest(live.zoom, isNew)) repaint();
  }

  const isMoving = () =>
    tween !== null ||
    wheelTimer !== 0 ||
    ['pan', 'pinch', 'zoom-drag'].includes(gesture.phase.kind);

  function requestShow() {
    if (frameRequest === 0) frameRequest = requestAnimationFrame(tick);
  }

  function tick(now: number) {
    frameRequest = 0;
    if (tween) {
      const { from, to, isGlide } = tween;
      const t = Math.min(1, Math.max(0, now - tween.startedAt) / (isGlide ? FLING_MS : EASE_MS));
      if (t >= 1) {
        live = to;
        tween = null;
        rest();
        return;
      }
      live = between(from, to, isGlide ? glide(t) : easeOut(t));
      requestShow();
    }
    show();
  }

  /**
   * The picture is drawn turned already. It starts out as it lay before, and swings round from there,
   * so that whoever pressed the button sees what turns, and which way.
   */
  function swing(before: MapStoreState, s: MapStoreState) {
    const degrees = ((s.turn - before.turn + 540) % 360) - 180; // the short way round
    const last = getComputedStyle(table); // which may still be on its way
    const rotate = (Number.parseFloat(last.rotate) || 0) - degrees;
    const scale = ((Number.parseFloat(last.scale) || 1) * live.zoom) / s.camera.zoom;
    const { x, y } = turnPivot(s.plot, { camera: live, turn: before.turn }, s);
    table.style.transformOrigin = `${x}px ${y}px`;
    table.animate({ rotate: [`${rotate}deg`, '0deg'], scale: [String(scale), '1'] }, SWING);
  }

  /** Straight to the store's camera, or there in steps. */
  function follow(s: MapStoreState) {
    const to = s.camera;
    const isCut = s.motion === 'jump' || s.motion === 'swing' || isNew;
    if (isCut || isStill() || isSameCamera(live, to)) {
      tween = null;
      live = to;
      rest();
      return;
    }
    tween = { from: live, to, startedAt: performance.now(), isGlide: s.motion === 'glide' };
    requestShow();
  }

  /** A finger or wheel stops the map where it is. A glide ends there. */
  function pause() {
    if (!tween) return;
    const { isGlide } = tween;
    tween = null;
    if (isGlide) store.getState().moveTo(live, 'jump');
  }

  /** Goes on to where the map was heading, when whatever paused it did not move it. */
  function resume() {
    if (tween || taken || gesture.fingers.length > 0) return;
    const s = store.getState();
    if (!isSameCamera(live, s.camera)) follow(s);
  }

  // ── Fingers ────────────────────────────────────────────────────────────────

  const place = (e: PointerEvent | WheelEvent | MouseEvent): Vec => {
    const box = root.getBoundingClientRect();
    return { x: e.clientX - box.left, y: e.clientY - box.top };
  };

  function feed(event: GestureEvent) {
    const s = store.getState();
    const f = frame(s);
    const { state, intents } = reduceGesture({ ...gesture, camera: live }, event, zoomLimits(f));
    gesture = state;
    if (!isSameCamera(state.camera, live)) {
      tween = null;
      live = keepOnPlot(state.camera, f);
      requestShow();
    }
    for (const intent of intents) act(intent);
  }

  function act(intent: GestureIntent) {
    switch (intent.type) {
      case 'tap':
        return handlers.tap(intent.at);
      case 'double-tap':
        return handlers.doubleTap(intent.at);
      case 'fling':
        return store.getState().moveTo(flingTarget(live, intent.velocity), 'glide');
      case 'settle':
        return store.getState().moveTo(live, 'jump');
    }
  }

  const pointerOf = (e: PointerEvent, type: MapPointer['type'], at: Vec): MapPointer => ({
    type,
    pointerId: e.pointerId,
    pointerType: e.pointerType === 'mouse' || e.pointerType === 'pen' ? e.pointerType : 'touch',
    screen: at,
    world: store.getState().toWorld(at),
    dragging: taken?.dragging ?? false,
    shiftKey: e.shiftKey,
    time: e.timeStamp,
  });

  function startHold({ timeStamp }: PointerEvent) {
    pressedAt = timeStamp;
    holdTimer = window.setTimeout(onHold, LONG_PRESS_MS);
  }

  function stopHold() {
    window.clearTimeout(holdTimer);
    holdTimer = 0;
  }

  function onDown(e: PointerEvent) {
    endWheel(); // whatever the press does starts from where the wheel has brought the map
    if (e.button !== 0) return;
    const at = place(e);
    isLongPress = false;
    try {
      root.setPointerCapture(e.pointerId); // so a drag that leaves the map still ends
    } catch {
      // The finger has already lifted, or a script made this event.
    }
    pause();
    stopHold();

    if (taken) {
      // A second finger turns whatever the tool was doing into a pinch.
      handlers.toolPointer({ ...pointerOf(e, 'cancel', taken.at), pointerId: taken.id });
      feed({ type: 'down', id: taken.id, at: taken.at, t: e.timeStamp });
      taken = null;
    } else if (gesture.fingers.length === 0 && handlers.toolPointer(pointerOf(e, 'down', at))) {
      taken = { id: e.pointerId, start: at, at, dragging: false };
      startHold(e);
      return;
    }
    feed({ type: 'down', id: e.pointerId, at, t: e.timeStamp });
    if (gesture.phase.kind === 'press') startHold(e);
  }

  function onMove(e: PointerEvent) {
    const at = place(e);
    if (taken?.id === e.pointerId) {
      taken.at = at;
      if (Math.hypot(at.x - taken.start.x, at.y - taken.start.y) > TAP_SLOP_PX) {
        taken.dragging = true;
        stopHold();
      }
      handlers.toolPointer(pointerOf(e, 'move', at));
      return;
    }
    if (!gesture.fingers.some((f) => f.id === e.pointerId)) return;
    feed({ type: 'move', id: e.pointerId, at, t: e.timeStamp });
    if (gesture.phase.kind !== 'press') stopHold();
  }

  function onUp(e: PointerEvent) {
    endWheel(); // it may have gone on while the button was down
    const at = place(e);
    const type = e.type === 'pointerup' ? 'up' : 'cancel';
    // While the app is busy a finger can lift before the timer has had its turn.
    const isLate = holdTimer !== 0 && e.timeStamp - pressedAt >= LONG_PRESS_MS;
    stopHold();
    if (isLate && type === 'up') onHold();
    if (taken?.id === e.pointerId) {
      const wasTap = type === 'up' && !taken.dragging;
      handlers.toolPointer(pointerOf(e, type, at));
      taken = null;
      if (wasTap) handlers.tap(at);
    } else {
      feed({ type, id: e.pointerId, at, t: e.timeStamp });
    }
    resume();
  }

  function onHeldTap(e: Event) {
    if (!gesture.lastTap || gesture.fingers.length > 0) return;
    gesture = { ...gesture, lastTap: null };
    handlers.doubleTap(place(e as MouseEvent), true);
  }

  /**
   * A finger has rested for a moment. If nothing wants the long press, it stays what it was: a tap
   * when it lifts, or a drag when it moves.
   */
  function onHold() {
    holdTimer = 0;
    const at = taken ? taken.at : gesture.phase.kind === 'press' ? gesture.phase.start : null;
    if (!at || !handlers.longPress(at, taken !== null)) return;
    isLongPress = true;
    if (!taken) {
      feed({ type: 'used' });
      return;
    }
    handlers.toolPointer({
      type: 'cancel',
      pointerId: taken.id,
      pointerType: 'touch',
      screen: at,
      world: store.getState().toWorld(at),
      dragging: false,
      shiftKey: false,
      time: performance.now(),
    });
    taken = null;
  }

  /** Browsers follow a lifted finger with a mouse click, which would close what has just opened. */
  function onTouchEnd(e: TouchEvent) {
    if (isLongPress && e.cancelable) e.preventDefault();
  }

  /** A wheel has no end, so the movement is over when it has been quiet for a moment. */
  function settleSoon() {
    window.clearTimeout(wheelTimer);
    wheelTimer = window.setTimeout(endWheel, WHEEL_REST_MS);
  }

  function endWheel() {
    if (wheelTimer === 0) return;
    window.clearTimeout(wheelTimer);
    wheelTimer = 0;
    store.getState().moveTo(live, 'jump');
  }

  function onWheel(e: WheelEvent) {
    e.preventDefault();
    pause();
    // The first step of a run tells a mouse from a trackpad, whose swipes also reach big steps. A
    // click in the middle settles the map, but it is still the same run.
    if (e.timeStamp - lastWheelAt > WHEEL_REST_MS) {
      isMouseWheel = e.deltaMode !== 0 || (e.deltaX === 0 && Math.abs(e.deltaY) >= WHEEL_NOTCH_PX);
    }
    lastWheelAt = e.timeStamp;
    const unit = e.deltaMode === 0 ? 1 : 33;
    const isPinch = e.ctrlKey || e.metaKey; // how trackpads report one
    if (isPinch || isMouseWheel) {
      const px = e.deltaY * unit * (isMouseWheel ? 1 : 4);
      feed({ type: 'zoom', at: place(e), factor: Math.exp(-px * ZOOM_PER_WHEEL_PX) });
    } else {
      feed({ type: 'scroll', dx: e.deltaX * unit, dy: e.deltaY * unit });
    }
    settleSoon();
  }

  // Safari has events of its own for a pinch. On a Mac they are the only sign of one. On a phone
  // they come on top of the touches, and would zoom the page even with `touch-action: none`.
  let pinchScale = 1;
  function onSafariPinch(e: Event) {
    e.preventDefault();
    const { scale } = e as Event & { scale: number };
    if (e.type === 'gesturechange' && !taken && gesture.fingers.length === 0) {
      pause();
      feed({ type: 'zoom', at: place(e as MouseEvent), factor: scale / pinchScale });
      settleSoon();
    }
    pinchScale = e.type === 'gesturestart' ? 1 : scale;
  }

  function onContextMenu(e: MouseEvent) {
    e.preventDefault();
    // Phones send this as part of a long press, which the timer already handles.
    if ((e as PointerEvent).pointerType === 'touch' || holdTimer || gesture.fingers.length) return;
    handlers.longPress(place(e), false);
  }

  /**
   * A mouse that goes on over the title would select the words there, and the browser takes the next
   * drag for one of that selection.
   */
  const onSelectStart = (e: Event) => e.preventDefault();

  root.addEventListener('selectstart', onSelectStart);
  root.addEventListener('pointerdown', onDown);
  root.addEventListener('pointermove', onMove);
  root.addEventListener('pointerup', onUp);
  root.addEventListener('pointercancel', onUp);
  root.addEventListener(HELD_TAP, onHeldTap);
  root.addEventListener('wheel', onWheel, { passive: false });
  root.addEventListener('contextmenu', onContextMenu);
  root.addEventListener('touchend', onTouchEnd, { passive: false });
  root.addEventListener('gesturestart', onSafariPinch, { passive: false });
  root.addEventListener('gesturechange', onSafariPinch, { passive: false });

  store.getState().setLiveCamera(() => live);
  const unsubscribe = store.subscribe((s, before) => {
    if (s.turn !== before.turn && s.motion === 'swing' && !isStill()) swing(before, s);
    if (s.camera !== before.camera || s.viewport !== before.viewport) follow(s);
  });
  repaint();

  return {
    repaint,
    sharpen: () => {
      if (!isMoving()) repaint();
    },
    destroy() {
      cancelAnimationFrame(frameRequest);
      cancelAnimationFrame(firstPictures);
      stopHold();
      window.clearTimeout(wheelTimer);
      unsubscribe();
      store.getState().setLiveCamera(null);
      root.removeEventListener('selectstart', onSelectStart);
      root.removeEventListener('pointerdown', onDown);
      root.removeEventListener('pointermove', onMove);
      root.removeEventListener('pointerup', onUp);
      root.removeEventListener('pointercancel', onUp);
      root.removeEventListener(HELD_TAP, onHeldTap);
      root.removeEventListener('wheel', onWheel);
      root.removeEventListener('contextmenu', onContextMenu);
      root.removeEventListener('touchend', onTouchEnd);
      root.removeEventListener('gesturestart', onSafariPinch);
      root.removeEventListener('gesturechange', onSafariPinch);
    },
  };
}

// ── Motion ───────────────────────────────────────────────────────────────────

const isSameCamera = (a: Camera, b: Camera) => a.x === b.x && a.y === b.y && a.zoom === b.zoom;

const easeOut = (t: number) => 1 - (1 - t) ** 3;

/** Starts at the finger's speed and dies away. */
const glide = (t: number) => (1 - Math.exp(-FLING_DECAY * t)) / (1 - Math.exp(-FLING_DECAY));

/**
 * Part of the way from one camera to another. Zoom changes evenly to the eye, and the point that
 * the two views share stays still on screen.
 */
export function between(from: Camera, to: Camera, t: number): Camera {
  const zoom = from.zoom * (to.zoom / from.zoom) ** t;
  if (Math.abs(to.zoom / from.zoom - 1) < 1e-6) {
    return { zoom, x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t };
  }
  // The share of the journey measured in 1/zoom, which is what x and y are proportional to.
  const share = (1 / from.zoom - 1 / zoom) / (1 / from.zoom - 1 / to.zoom);
  return { zoom, x: from.x + (to.x - from.x) * share, y: from.y + (to.y - from.y) * share };
}
