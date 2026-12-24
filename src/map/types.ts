/**
 * What the map shares with everything that plugs into it: selection targets, the drawable scene,
 * and the layer and tool interfaces (docs/03-architecture.md §3 rule 3 and §6).
 *
 * Three spaces are used, all with x to the right and y down:
 * - world: integer centimetres on the plot, as stored;
 * - screen: CSS pixels from the map's top-left corner;
 * - bed-local: centimetres from a bed's own corner, see `toBedLocal` in domain/geometry.
 */
import type { ComponentType, ReactNode } from 'react';
import type { Camera, Vec, Viewport } from '../domain/geometry';
import type {
  Area,
  Bed,
  Cover,
  GlyphKey,
  ISODate,
  Mulch,
  Plot,
  Shape,
  Structure,
  Tree,
} from '../domain/types';

// ── Selection ────────────────────────────────────────────────────────────────

export type MapTargetKind = 'bed' | 'tree' | 'structure' | 'area';

/** One thing on the map that can be tapped, selected and opened in a sheet. */
export interface MapTarget {
  kind: MapTargetKind;
  id: string;
}

// ── What is drawn ────────────────────────────────────────────────────────────

/** The same shape that `useLayout()` in src/db returns. */
export interface MapLayout {
  plot: Plot;
  areas: Area[];
  beds: Bed[];
  trees: Tree[];
  structures: Structure[];
}

/** 0 seed, 1 seedling, 2 juvenile, 3 mature, 4 fruiting or bolting. */
export type GrowthStage = 0 | 1 | 2 | 3 | 4;

/** A planting on one date, ready to draw. It stays bed-local, so it moves with its bed. */
export interface PlantLook {
  plantingId: string;
  bedId: string;
  /** Bed-local; absent = the whole bed. */
  region?: Shape;
  cropName: string;
  glyph: GlyphKey;
  /** The crop's accent colour. */
  colour: string;
  /** Bed-local plant centres. */
  positions: readonly Vec[];
  /** How wide one plant is on this date. */
  plantCm: number;
  stage: GrowthStage;
  /** Keeps each plant's small variations the same between renders. */
  seed: number;
  /** Not in the ground yet on this date: drawn lighter. */
  planned?: boolean;
}

/** How a bed looks on one date. Anything left out is drawn from the bed's own record. */
export interface BedLook {
  moisture?: 'wet' | 'fine' | 'soon' | 'today';
  manured?: boolean;
  weedy?: boolean;
  /** What was on the bed on that date, when it differs from the bed's current value. */
  cover?: Cover;
  mulch?: Mulch;
  /** Words a screen reader adds after the bed's name, such as "onions" or "water soon". */
  spoken?: readonly string[];
}

/**
 * Tells the map what is growing and how the beds are. The map cannot read the database, so features
 * supply this: export these as `mapSources` from a feature. All of them are always on.
 *
 * The map joins the results in `order`: `plants` are added together, `beds` are merged field by
 * field with later sources winning, and `spoken` words are added together.
 */
export interface MapSource {
  id: string;
  order: number;
  /**
   * Called as a React hook. Keep the result stable while its inputs are unchanged. The layout is
   * the stored one, without shapes that are being dragged, so dragging never recomputes this.
   */
  useLooks(
    layout: MapLayout,
    date: ISODate,
  ): { plants?: readonly PlantLook[]; beds?: Readonly<Record<string, BedLook>> };
}

/**
 * Drawing order, bottom to top. Hedges and fences are among the structures. `overlay` is where a
 * layer paints beds; `labels` and above are never covered by data.
 */
export const bands = [
  'ground',
  'areas',
  'beds',
  'structures',
  'plants',
  'trees',
  'zones',
  'overlay',
  'labels',
  'badges',
] as const;
export type Band = (typeof bands)[number];

interface NodeBase {
  /** Unique in the scene and the same from one render to the next. */
  key: string;
  band: Band;
  /** A CSS class for transitions and tests. */
  className?: string;
}

interface Painted {
  /** Any CSS paint. Use tokens: `var(--map-soil)`, `var(--moist-wet)` or `url(#texture)`. */
  fill?: string;
  stroke?: string;
  /** Stroke width that scales with the map … */
  strokeCm?: number;
  /** … or that stays the same on screen. */
  strokePx?: number;
  /** Dash pattern in screen pixels, for a `strokePx`. */
  dashPx?: readonly number[];
  opacity?: number;
}

export interface ShapeNode extends NodeBase, Painted {
  type: 'shape';
  shape: Shape;
  cornerCm?: number;
  /** Shifts the drawing in the world, for shadows. */
  offset?: Vec;
}

export interface PathNode extends NodeBase, Painted {
  type: 'path';
  /** SVG path data in world centimetres. */
  d: string;
}

export interface PlantsNode extends NodeBase {
  type: 'plants';
  look: PlantLook;
  /** The planted ground, in world centimetres. */
  ground: Shape;
  /** World centimetres. */
  items: readonly { x: number; y: number; sizeCm: number; turnDeg: number }[];
}

/** Text that stays inside a shape and keeps its size on screen, or is left out when it cannot fit. */
export interface LabelNode extends NodeBase {
  type: 'label';
  text: string;
  /** Tried when the text does not fit, such as a letter or a number. */
  short?: string;
  /** Shown under the text when there is room. */
  detail?: string;
  /** World centimetres. */
  within: Shape;
}

/** A small drawing that stays upright and the same size on screen, such as a badge or a pin. */
export interface MarkNode extends NodeBase {
  type: 'mark';
  /** World centimetres. */
  at: Vec;
  /** SVG content in pixels, centred on 0,0. */
  content: ReactNode;
  /** Left out when the map is zoomed out further than this many pixels per centimetre. */
  minZoom?: number;
}

/** Anything else, as SVG content in world centimetres. */
export interface CustomNode extends NodeBase {
  type: 'custom';
  content: ReactNode;
}

export type SceneNode = ShapeNode | PathNode | PlantsNode | LabelNode | MarkNode | CustomNode;

export interface Scene {
  /** With `MapState.drafts` applied, so everything drawn follows a shape while it is dragged. */
  layout: MapLayout;
  plants: readonly PlantLook[];
  bedLooks: Readonly<Record<string, BedLook>>;
  /** The date drawn, which the season scrubber can move away from today. */
  date: ISODate;
  /** In drawing order. */
  nodes: readonly SceneNode[];
}

// ── The map's state ──────────────────────────────────────────────────────────

/** Turns the drawing clockwise so that a wide plot can fill a tall screen. */
export type MapTurn = 0 | 90 | 180 | 270;

export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface MapState {
  /**
   * Where the map is, or is heading when a move is animated. Not updated during a gesture. On a
   * turned map x and y are in turned space, so convert points with `toWorld` and `toScreen`, not
   * with `screenToWorld` from domain/geometry.
   */
  camera: Camera;
  viewport: Viewport;
  /**
   * Edges covered by a sheet or controls, in pixels: the largest that any owner has set. Fitting
   * and revealing keep clear of them.
   */
  insets: Insets;
  turn: MapTurn;
  /** Beds never move in 'view'. */
  mode: 'view' | 'edit';
  selection: MapTarget | null;
  /** The chosen layer chip; null = Natural. */
  layerId: string | null;
  /** The tool a feature has switched on, for tools that test it in `isActive`. */
  toolId: string | null;
  /** A date picked with the season scrubber; null = today. */
  date: ISODate | null;
  /**
   * Shapes being dragged, by the id of a bed, area, structure or tree (a circle: its centre and
   * canopy), drawn in place of the stored ones until they are saved.
   */
  drafts: Readonly<Record<string, Shape>>;
}

export interface MapActions {
  select(target: MapTarget | null): void;
  setMode(mode: MapState['mode']): void;
  setLayer(id: string | null): void;
  setTool(id: string | null): void;
  setDate(date: ISODate | null): void;
  setTurn(turn: MapTurn): void;
  /** Each owner, such as 'sheet' or 'scrubber', sets its own; null takes them away. */
  setInsets(owner: string, insets: Partial<Insets> | null): void;
  setDraft(id: string, shape: Shape | null): void;
  /**
   * Call this when a draft has been saved, in place of `setDraft(id, null)`. The draft goes when the
   * map has the stored shape to draw, so nothing jumps back in between.
   */
  settleDraft(id: string): void;
  clearDrafts(): void;
  /** Whole plot in view. */
  fit(): void;
  /** Steps about the middle of what is visible: 1.5 zooms in, 1 / 1.5 zooms out. */
  zoomBy(factor: number): void;
  panBy(dxPx: number, dyPx: number): void;
  /**
   * Moves just enough to show a shape clear of the insets. `zoom` also brings it close. `minZoom`
   * shows all of it and brings it only so close, in pixels per centimetre, if it is much further off.
   */
  reveal(shape: Shape, options?: { zoom?: boolean; minZoom?: number }): void;
  /** For the camera on screen at this moment, also in the middle of a gesture. */
  toWorld(screen: Vec): Vec;
  toScreen(world: Vec): Vec;
  /** The world point in the middle of what the insets leave visible. */
  centre(): Vec;
}

// ── Layers ───────────────────────────────────────────────────────────────────

/** A way of colouring or adding to the map. Export these as `mapLayers` from a feature. */
export interface MapLayer {
  id: string;
  order: number;
  /** The chip's words. */
  label: string;
  /**
   * 'choice' (the default) is a chip, one on at a time. 'always' is on whenever the map is shown,
   * for things such as weather, and has no chip.
   */
  kind?: 'choice' | 'always';
  /**
   * Returns what to draw on top of the scene. It is called as a React hook while the layer is on,
   * so it may read data with other hooks. A node with the key of one already in the scene, such as
   * `bed:<id>:label`, takes its place.
   */
  useNodes(scene: Scene): readonly SceneNode[];
  /** Explains every mark in the layer. Always on screen while a 'choice' layer is on. */
  Legend?: ComponentType;
  /** Fade the painted plot so that the data reads. Defaults to true for 'choice'. */
  fadesPlot?: boolean;
}

// ── Tools ────────────────────────────────────────────────────────────────────

export interface MapPointer {
  type: 'down' | 'move' | 'up' | 'cancel';
  pointerId: number;
  pointerType: 'touch' | 'mouse' | 'pen';
  screen: Vec;
  world: Vec;
  /** True once the pointer has moved past the tap tolerance since it went down. */
  dragging: boolean;
  shiftKey: boolean;
  /** Milliseconds, from the event. */
  time: number;
}

export interface MapTap {
  screen: Vec;
  world: Vec;
  /** Everything under the finger, top first. */
  hits: readonly MapTarget[];
}

export interface MapToolContext extends MapActions {
  getState(): MapState;
  scene: Scene;
  /** Pixels per centimetre on screen at this moment. */
  zoom(): number;
  /** Topmost first. By default, what the current mode lets a tap select. */
  hitTest(world: Vec, kinds?: readonly MapTargetKind[]): readonly MapTarget[];
}

/** Takes over some of the map's touches. Export these as `mapTools` from a feature. */
export interface MapTool {
  id: string;
  /** Lower is asked first. */
  order: number;
  isActive(state: MapState): boolean;
  /**
   * Return true from 'down' to take that finger: the map will not pan with it. If a second finger
   * then starts a pinch, the tool gets 'cancel' and the map takes over.
   *
   * A taken finger that lifts without dragging is still a tap: after 'up' the map calls `onTap`
   * and, if that is not handled, selects as usual. One that rests for a moment and then drags is
   * still a drag, unless `onLongPress` handles the press, which ends it with 'cancel'.
   */
  onPointer?(event: MapPointer, ctx: MapToolContext): boolean | undefined;
  /** Return true when handled; otherwise the map selects what was tapped. */
  onTap?(tap: MapTap, ctx: MapToolContext): boolean | undefined;
  onLongPress?(tap: MapTap, ctx: MapToolContext): boolean | undefined;
  /** Keys pressed while the map has focus. Return true when handled. */
  onKey?(event: KeyboardEvent, ctx: MapToolContext): boolean | undefined;
  /** SVG drawn above the scene in world centimetres. Divide by `zoom` for a constant screen size. */
  WorldOverlay?: ComponentType<{ scene: Scene; zoom: number }>;
  /** HTML over the map. Touches pass through it except where `pointer-events: auto` is set. */
  ScreenOverlay?: ComponentType<{ scene: Scene }>;
}
