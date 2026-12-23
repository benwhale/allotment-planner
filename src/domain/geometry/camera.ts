/** Camera maths for the map. x, y is the world point at the screen's top-left; zoom is px per cm. */
import type { Bounds, Vec } from './shapes';

export interface Camera {
  x: number;
  y: number;
  zoom: number;
}

export interface Viewport {
  width: number;
  height: number;
}

export interface ZoomLimits {
  min: number;
  max: number;
}

export function screenToWorld(camera: Camera, p: Vec): Vec {
  return { x: camera.x + p.x / camera.zoom, y: camera.y + p.y / camera.zoom };
}

export function worldToScreen(camera: Camera, p: Vec): Vec {
  return { x: (p.x - camera.x) * camera.zoom, y: (p.y - camera.y) * camera.zoom };
}

const clamp = (n: number, { min, max }: ZoomLimits) => Math.min(max, Math.max(min, n));

export function panBy(camera: Camera, dxPx: number, dyPx: number): Camera {
  return { ...camera, x: camera.x - dxPx / camera.zoom, y: camera.y - dyPx / camera.zoom };
}

/** Zooms so that the world point under `at` stays there. */
export function zoomAt(camera: Camera, at: Vec, factor: number, limits: ZoomLimits): Camera {
  const zoom = clamp(camera.zoom * factor, limits);
  const world = screenToWorld(camera, at);
  return { zoom, x: world.x - at.x / zoom, y: world.y - at.y / zoom };
}

/** Two fingers move from one pair of screen points to another: zoom about, and follow, the midpoint. */
export function applyPinch(
  camera: Camera,
  from: readonly [Vec, Vec],
  to: readonly [Vec, Vec],
  limits: ZoomLimits,
): Camera {
  const spread = ([a, b]: readonly [Vec, Vec]) => Math.hypot(a.x - b.x, a.y - b.y);
  const middle = ([a, b]: readonly [Vec, Vec]) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  const start = spread(from);
  const mid = middle(from);
  const zoomed = zoomAt(camera, mid, start > 0 ? spread(to) / start : 1, limits);
  const end = middle(to);
  return panBy(zoomed, end.x - mid.x, end.y - mid.y);
}

/** Centres a box in the viewport with a margin in pixels. */
export function fitBounds(
  box: Bounds,
  viewport: Viewport,
  marginPx: number,
  limits: ZoomLimits,
): Camera {
  const width = Math.max(1, viewport.width - marginPx * 2);
  const height = Math.max(1, viewport.height - marginPx * 2);
  const zoom = clamp(Math.min(width / Math.max(1, box.w), height / Math.max(1, box.h)), limits);
  return {
    zoom,
    x: box.x + box.w / 2 - viewport.width / 2 / zoom,
    y: box.y + box.h / 2 - viewport.height / 2 / zoom,
  };
}
