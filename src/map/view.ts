/**
 * Where the plot sits on the screen. The plot can be turned in quarter steps, so there is one space
 * between world and screen: "turned" centimetres, whose box starts at 0,0. The camera works there,
 * which keeps all the camera maths in domain/geometry unaware of turning.
 */
import {
  type Bounds,
  bounds,
  boundsOfPoints,
  type Camera,
  fitBounds,
  outline,
  screenToWorld,
  type Vec,
  type Viewport,
  worldToScreen,
  type ZoomLimits,
  zoomAt,
} from '../domain/geometry';
import type { Shape } from '../domain/types';
import type { Insets, MapLayout, MapTurn } from './types';

export interface PlotSize {
  widthCm: number;
  heightCm: number;
}

/** The plot, and the box around everything on it: a canopy may reach over the boundary. */
export interface PlotExtent extends PlotSize {
  extent: Bounds;
}

/** Everything needed to place the plot on the screen. */
export interface Frame {
  plot: PlotExtent;
  turn: MapTurn;
  viewport: Viewport;
  insets: Insets;
}

export const noInsets: Insets = { top: 0, right: 0, bottom: 0, left: 0 };

const MARGIN_PX = 16;
const MIN_FIT_PX = 160;
/** One centimetre is never drawn larger than this many pixels. */
const MAX_ZOOM = 4;

// ── Turning ──────────────────────────────────────────────────────────────────

const isSideways = (turn: MapTurn) => turn === 90 || turn === 270;

/** A box in the world, by default the plot's own, as it lies in turned space. */
export function turnedBox(
  plot: PlotSize,
  turn: MapTurn,
  box: Bounds = { x: 0, y: 0, w: plot.widthCm, h: plot.heightCm },
): Bounds {
  return boundsOfPoints([
    toTurned(box, plot, turn),
    toTurned({ x: box.x + box.w, y: box.y + box.h }, plot, turn),
  ]);
}

export function toTurned({ x, y }: Vec, plot: PlotSize, turn: MapTurn): Vec {
  switch (turn) {
    case 0:
      return { x, y };
    case 90:
      return { x: plot.heightCm - y, y: x };
    case 180:
      return { x: plot.widthCm - x, y: plot.heightCm - y };
    case 270:
      return { x: y, y: plot.widthCm - x };
  }
}

export function fromTurned({ x, y }: Vec, plot: PlotSize, turn: MapTurn): Vec {
  switch (turn) {
    case 0:
      return { x, y };
    case 90:
      return { x: y, y: plot.heightCm - x };
    case 180:
      return { x: plot.widthCm - x, y: plot.heightCm - y };
    case 270:
      return { x: plot.widthCm - y, y: x };
  }
}

/** The same turn as an SVG transform. */
export function turnMatrix(plot: PlotSize, turn: MapTurn): string {
  const { widthCm: w, heightCm: h } = plot;
  switch (turn) {
    case 0:
      return 'matrix(1 0 0 1 0 0)';
    case 90:
      return `matrix(0 1 -1 0 ${h} 0)`;
    case 180:
      return `matrix(-1 0 0 -1 ${w} ${h})`;
    case 270:
      return `matrix(0 -1 1 0 0 ${w})`;
  }
}

/** A shape as it appears in turned space. A rectangle stays one, so labels know its sides. */
export function turnShape(shape: Shape, plot: PlotSize, turn: MapTurn): Shape {
  if (turn === 0) return shape;
  if (shape.type === 'circle') {
    const c = toTurned({ x: shape.cx, y: shape.cy }, plot, turn);
    return { ...shape, cx: c.x, cy: c.y };
  }
  if (shape.type === 'rect') {
    const c = toTurned({ x: shape.x + shape.w / 2, y: shape.y + shape.h / 2 }, plot, turn);
    const [w, h] = isSideways(turn) ? [shape.h, shape.w] : [shape.w, shape.h];
    return { ...shape, x: c.x - w / 2, y: c.y - h / 2, w, h };
  }
  return {
    type: 'polygon',
    points: outline(shape).map((p) => {
      const q = toTurned(p, plot, turn);
      return [q.x, q.y];
    }),
  };
}

// ── Screen and world ─────────────────────────────────────────────────────────

interface Placement {
  plot: PlotSize;
  turn: MapTurn;
}

export function screenToPlot(camera: Camera, p: Vec, { plot, turn }: Placement): Vec {
  return fromTurned(screenToWorld(camera, p), plot, turn);
}

export function plotToScreen(camera: Camera, p: Vec, { plot, turn }: Placement): Vec {
  return worldToScreen(camera, toTurned(p, plot, turn));
}

/** Where the map is, and which way round the plot lies there. */
interface Look {
  camera: Camera;
  turn: MapTurn;
}

/**
 * The one point of the screen that stays where it is while the plot goes from one look to another
 * by turning and growing about it. Only for two that lie differently.
 */
export function turnPivot(plot: PlotSize, before: Look, after: Look): Vec {
  const cornerOf = ({ camera, turn }: Look) => plotToScreen(camera, { x: 0, y: 0 }, { plot, turn });
  const a = cornerOf(before);
  const b = cornerOf(after);
  const size = before.camera.zoom / after.camera.zoom;
  const rad = ((before.turn - after.turn) * Math.PI) / 180;
  const cos = size * Math.cos(rad);
  const sin = size * Math.sin(rad);
  // Back from `after`, each point turns and shrinks about `b`, which itself goes to `a`. This solves
  // that for the point that comes out where it went in.
  const x = a.x - cos * b.x + sin * b.y;
  const y = a.y - sin * b.x - cos * b.y;
  const d = (1 - cos) ** 2 + sin ** 2;
  return { x: ((1 - cos) * x - sin * y) / d, y: (sin * x + (1 - cos) * y) / d };
}

/** What the insets leave visible, in screen pixels. */
export function clearArea({ viewport, insets }: Pick<Frame, 'viewport' | 'insets'>): Bounds {
  return {
    x: insets.left,
    y: insets.top,
    w: Math.max(1, viewport.width - insets.left - insets.right),
    h: Math.max(1, viewport.height - insets.top - insets.bottom),
  };
}

export function clearCentre(frame: Pick<Frame, 'viewport' | 'insets'>): Vec {
  const c = clearArea(frame);
  return { x: c.x + c.w / 2, y: c.y + c.h / 2 };
}

// ── Where the camera may go ──────────────────────────────────────────────────

const anyZoom: ZoomLimits = { min: 0.001, max: MAX_ZOOM };

/**
 * Puts a box in turned space in the middle of the clear area, as large as the limits allow. A sheet
 * pulled all the way up leaves next to nothing clear, and the plot should not shrink to a dot
 * behind it, so there is always a strip to fill.
 */
function frameBox(box: Bounds, frame: Frame, marginPx: number, limits: ZoomLimits): Camera {
  const clear = clearArea(frame);
  const width = Math.max(clear.w, Math.min(MIN_FIT_PX, frame.viewport.width));
  const height = Math.max(clear.h, Math.min(MIN_FIT_PX, frame.viewport.height));
  const camera = fitBounds(box, { width, height }, marginPx, limits);
  return { ...camera, x: camera.x - clear.x / camera.zoom, y: camera.y - clear.y / camera.zoom };
}

/** Everything on the plot, as large as it goes. */
export function fitCamera(frame: Frame): Camera {
  const { plot, turn } = frame;
  return frameBox(turnedBox(plot, turn, plot.extent), frame, MARGIN_PX, anyZoom);
}

/** From a little smaller than the whole plot up to single plants. */
export function zoomLimits(frame: Frame): ZoomLimits {
  return { min: Math.min(MAX_ZOOM, fitCamera(frame).zoom * 0.75), max: MAX_ZOOM };
}

/** Keeps the middle of the clear area on the plot, so the plot can never be lost off screen. */
export function keepOnPlot(camera: Camera, frame: Frame): Camera {
  const box = turnedBox(frame.plot, frame.turn);
  const at = clearCentre(frame);
  const middle = screenToWorld(camera, at);
  const x = Math.min(box.w, Math.max(0, middle.x));
  const y = Math.min(box.h, Math.max(0, middle.y));
  if (x === middle.x && y === middle.y) return camera;
  return { zoom: camera.zoom, x: x - at.x / camera.zoom, y: y - at.y / camera.zoom };
}

export interface RevealOptions {
  /** Brings it as close as it goes. */
  zoom?: boolean;
  /**
   * Shows all of it, and brings it this close, in pixels per centimetre, when it is much further
   * off and there is room.
   */
  minZoom?: number;
  /** Puts something too large to be seen whole in the middle, also when some of it is in view. */
  centre?: boolean;
}

/** Further off than this share of `minZoom` is much further off. */
const FAR_OFF = 0.8;

/** As much of the map, or of something large on it, as it takes to see it and take hold of it. */
const ENOUGH_PX = 96;

/**
 * Moves just enough to show a shape in the clear area. Behind a sheet that is all the way up there
 * is nowhere to show it, and the map stays where it is.
 */
export function revealCamera(
  from: Camera,
  shape: Shape,
  frame: Frame,
  options: RevealOptions = {},
): Camera {
  const clear = clearArea(frame);
  if (Math.min(clear.w, clear.h) < ENOUGH_PX) return from;
  const box = bounds(turnShape(shape, frame.plot, frame.turn));
  if (options.zoom) {
    const limits = zoomLimits(frame);
    // Leave some of the neighbours in view, and stop short of single plants for a small bed.
    const close = frameBox(box, frame, MARGIN_PX * 2.5, { min: limits.min, max: 1.6 });
    return keepOnPlot(close, frame);
  }
  let camera = from;
  if (options.minZoom) {
    const isFarOff = camera.zoom < options.minZoom * FAR_OFF;
    const largest = frameBox(box, frame, MARGIN_PX, zoomLimits(frame)).zoom;
    const zoom = Math.min(isFarOff ? Math.max(options.minZoom, camera.zoom) : camera.zoom, largest);
    const middle = worldToScreen(camera, { x: box.x + box.w / 2, y: box.y + box.h / 2 });
    camera = zoomAt(camera, middle, zoom / camera.zoom, zoomLimits(frame));
  }
  const corner = worldToScreen(camera, box);
  const shift = (start: number, size: number, from: number, room: number) => {
    if (size > room - MARGIN_PX * 2 + 0.5) {
      // Too large to be seen whole. Somebody who is at work on one end of it is left there.
      const seen = Math.min(start + size, from + room) - Math.max(start, from);
      const isEnough = seen >= ENOUGH_PX && !options.centre;
      return isEnough ? 0 : from + room / 2 - (start + size / 2);
    }
    if (start < from + MARGIN_PX) return from + MARGIN_PX - start;
    const overrun = start + size - (from + room - MARGIN_PX);
    return overrun > 0 ? -overrun : 0;
  };
  const dx = shift(corner.x, box.w * camera.zoom, clear.x, clear.w);
  const dy = shift(corner.y, box.h * camera.zoom, clear.y, clear.h);
  // Rounding alone must not count as a move: the map would stop refitting itself.
  if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) return camera.zoom === from.zoom ? from : camera;
  return { ...camera, x: camera.x - dx / camera.zoom, y: camera.y - dy / camera.zoom };
}

/** The same view after the screen changed size: the middle stays in the middle. */
export function resizeCamera(camera: Camera, before: Frame, after: Frame): Camera {
  const middle = screenToWorld(camera, clearCentre(before));
  const at = clearCentre(after);
  return keepOnPlot(
    { zoom: camera.zoom, x: middle.x - at.x / camera.zoom, y: middle.y - at.y / camera.zoom },
    after,
  );
}

/** The box around the plot and everything on it, for `PlotExtent`. */
export function extentOf({ plot, areas, beds, trees, structures }: MapLayout): PlotExtent {
  const { widthCm, heightCm } = plot;
  const boxes: Bounds[] = [
    { x: 0, y: 0, w: widthCm, h: heightCm },
    ...[...areas, ...beds, ...structures].map((row) => bounds(row.shape)),
    ...trees.map(({ x, y, canopyRadiusCm: r }) => ({ x: x - r, y: y - r, w: r * 2, h: r * 2 })),
  ];
  const corners = boxes.flatMap((b) => [b, { x: b.x + b.w, y: b.y + b.h }]);
  return { widthCm, heightCm, extent: boundsOfPoints(corners) };
}
