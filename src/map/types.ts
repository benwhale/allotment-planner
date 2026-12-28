/**
 * What the map shares with everything that plugs into it: selection targets, the drawable scene,
 * and the layer and tool interfaces (docs/03-architecture.md §3 rule 3 and §6).
 *
 * Three spaces are used, all with x to the right and y down:
 * - world: integer centimetres on the plot, as stored;
 * - screen: CSS pixels from the map's top-left corner;
 * - bed-local: centimetres from a bed's own corner, see `toBedLocal` in domain/geometry.
 */
import type { LucideIcon } from 'lucide-react';
import type { ComponentType, ReactNode } from 'react';
import type { Art } from '../art';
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

/** Where one plant stands. `row` is the drill it is in; a plant that was scattered has none. */
export interface PlantSpot extends Vec {
  row?: number;
}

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
  /** Bed-local plant centres. Pass the same list again while it is unchanged: drawings are kept by it. */
  positions: readonly PlantSpot[];
  /**
   * How wide one plant is on this date. The map uses it for the rows and rings of what is planned.
   * What is in the ground goes by its drawing.
   */
  plantCm: number;
  /**
   * How wide one plant is when it is grown, the same at every stage: its drawing is made for that
   * size, and the stage does the growing. For patches of a scattered crop it is the width of a patch.
   */
  spreadCm: number;
  stage: GrowthStage;
  /** Keeps each plant's small variations the same between renders. */
  seed: number;
  /** Not in the ground yet on this date: drawn dashed. */
  planned?: boolean;
}

/** How much water a bed has, in four steps. */
export type Moisture = 'wet' | 'fine' | 'soon' | 'today';

/** How a bed looks on one date. Anything left out is drawn from the bed's own record. */
export interface BedLook {
  /** How wet the soil is, drawn as its tone. */
  moisture?: Moisture;
  /**
   * How soon somebody has to water the bed, for the beds that the Today screen asks to water. Drawn
   * on the bed's plate as the mark of that stamp, and spoken. The others get no mark.
   */
  needsWater?: 'soon' | 'today';
  manured?: boolean;
  weedy?: boolean;
  /** What was on the bed on that date, when it differs from the bed's current value. */
  cover?: Cover;
  mulch?: Mulch;
  /**
   * Words a screen reader adds after the bed's name, such as "manured". The map says by itself what
   * grows in the bed and whether it needs water.
   */
  spoken?: readonly string[];
}

/** What a structure has to show on one date that its record does not say. */
export interface StructureLook {
  /**
   * Litres in a water butt, drawn as the ring round its lid. Its record only has the level that the
   * user last saw. Null when nobody knows, such as months from now: then it has no ring.
   */
  levelL?: number | null;
  /** Words a screen reader adds after its name, such as "half full". */
  spoken?: readonly string[];
}

/**
 * Tells the map what is growing and how the beds are. The map cannot read the database, so features
 * supply this: export these as `mapSources` from a feature. All of them are always on.
 *
 * The map joins the results in `order`: `plants` are added together, `beds` and `structures` are
 * merged field by field with later sources winning, and `spoken` words are added together.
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
  ): {
    plants?: readonly PlantLook[];
    beds?: Readonly<Record<string, BedLook>>;
    structures?: Readonly<Record<string, StructureLook>>;
  };
}

/**
 * Drawing order, bottom to top. Hedges and fences are among the structures. `overlay` is for what a
 * layer draws over everything on the plot; names in `labels` and above are never covered by it.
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
  /** The ink line round built things, as fine on screen at every zoom. Takes the place of `stroke`. */
  keyLine?: boolean;
  /** Stroke width that scales with the map … */
  strokeCm?: number;
  /** … or that stays the same on screen. */
  strokePx?: number;
  /** Dash pattern in screen pixels, for a `strokePx`. */
  dashPx?: readonly number[];
  opacity?: number;
  /**
   * Left out while one centimetre is fewer pixels than this: for the marks of a texture, which
   * are noise when the whole plot is in view.
   */
  minZoom?: number;
}

export interface ShapeNode extends NodeBase, Painted {
  type: 'shape';
  shape: Shape;
  cornerCm?: number;
  /**
   * Makes it a shadow, which falls this far from the shape as it is seen, whichever way the map is
   * turned. It ends at the edge of the plot, as the plan does.
   */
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
  /** Where the corner that `look.positions` are measured from is in the world. */
  at: Vec;
  /** How far the bed is turned. */
  turnDeg: number;
  /** The bed without its boards, in the same coordinates as `look.positions`. */
  soil: Shape;
  /** Drawn as rows however close the map is, for a layer about the crops. */
  isPlain?: boolean;
}

/**
 * A drawing from the art library. It stays upright as it is seen, whichever way the map is turned,
 * because its shadow and its lit side belong to the map's one sun.
 */
export interface ArtNode extends NodeBase {
  type: 'art';
  /** The drawing, or one for each way the map can be turned. */
  art: Art | Readonly<Record<MapTurn, Art>>;
  /** Its middle, in world centimetres. */
  at: Vec;
  /** How wide the drawing's box is, in centimetres. */
  widthCm: number;
  /**
   * For a built thing, which turns with its footprint and with the map: how far its shape is
   * turned. Its drawing is made for the turn, so that its lit side still faces the sun.
   */
  turnDeg?: number;
  opacity?: number;
}

/** The steps that the grid can be read to. */
export type GridStep = 100 | 50 | 10;

/**
 * A name on a plate. It keeps its size on screen and stays inside its shape: across it, else up it,
 * else shortened, else left out (docs/02-design.md §5.2).
 */
export interface LabelNode extends NodeBase {
  type: 'label';
  text: string;
  /** The name of the thing itself, which is only drawn when names are asked for. */
  isName?: boolean;
  /** Tried when the text does not fit, such as a number. */
  short?: string;
  /** Tried when that does not fit either. */
  shortest?: string;
  /** Pixels at the lower right of `within` that a mark takes there. The plate stays clear of them. */
  cornerPx?: { w: number; h: number };
  /** Said after the name of the bed, when a layer writes something else on its plate. */
  spoken?: string;
  /** Adds the square of a water stamp. It is drawn even where no name fits. */
  moisture?: Moisture;
  /** World centimetres. */
  within: Shape;
  /** The width of the boards or walls that the plate keeps clear of when there is room. */
  edgeCm?: number;
  /** Hangs the plate under the middle of the shape, where a tree has its trunk. */
  isHung?: boolean;
  /** A dashed key line, for what is only drafted. `PlotPicture` draws it. */
  isDashed?: boolean;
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

export type SceneNode =
  ShapeNode | PathNode | PlantsNode | ArtNode | LabelNode | MarkNode | CustomNode;

/** How a scene shows what grows: as it looks, as plain rows, or not at all. */
export type Crops = 'drawn' | 'rows' | 'none';

export interface Scene {
  /** With `MapState.drafts` applied, so everything drawn follows a shape while it is dragged. */
  layout: MapLayout;
  /**
   * The layout as it is saved. While a corner of a bed is dragged, `cornerShift` in domain/geometry
   * from the shape here to the one in `layout` keeps the things in the bed where they stand.
   */
  stored: MapLayout;
  plants: readonly PlantLook[];
  bedLooks: Readonly<Record<string, BedLook>>;
  structureLooks: Readonly<Record<string, StructureLook>>;
  /** The date drawn, which the season scrubber can move away from today. */
  date: ISODate;
  /** What is drawn of the crops. A layer that adds to their drawings does so only while 'drawn'. */
  crops: Crops;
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
   * and revealing keep clear of them. A map that nobody has moved keeps the size that it has with
   * the insets for home, and only moves aside for the selection.
   */
  insets: Insets;
  turn: MapTurn;
  /**
   * Beds only move in 'edit'. In 'date' the plot is looked at on a day other than today: it is as in
   * 'view', with its layer, but the sheet of a bed has only what holds for that day.
   */
  mode: 'view' | 'edit' | 'date';
  selection: MapTarget | null;
  /** The layer chosen in View; null = Natural. `shownLayerId` tells what is on the map with it. */
  layerId: string | null;
  /**
   * How far apart the closest lines of the grid are in View mode, or null without a grid. Edit mode
   * always has one, which gets finer as the map comes closer.
   */
  gridCm: GridStep | null;
  /** Names on the plates. What a layer writes there and the marks for water are always drawn. */
  hasNames: boolean;
  /** The tool a feature has switched on, for tools that test it in `isActive`. */
  toolId: string | null;
  /** A date picked with the season scrubber; null = today. */
  date: ISODate | null;
  /**
   * In 'date': the day in the picture, which comes after `date` while somebody pulls through the
   * year. For words that belong to the picture. Null until the map has drawn a day in this mode.
   */
  drawnDate: ISODate | null;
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
  setGrid(gridCm: GridStep | null): void;
  setNames(isOn: boolean): void;
  setTool(id: string | null): void;
  setDate(date: ISODate | null): void;
  /** Straight away, or `isSeen` for somebody who has just asked for it: then the plot swings round. */
  setTurn(turn: MapTurn, isSeen?: boolean): void;
  /**
   * Each owner, such as 'sheet' or 'scrubber', sets its own; null takes them away. `atHome` is what
   * it covers when nothing is open over the map or beside it, if that is not the same: null for a
   * sheet.
   */
  setInsets(owner: string, insets: Partial<Insets> | null, atHome?: Partial<Insets> | null): void;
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
  /** While a tool has the finger, this is the map going along, and not somebody moving the map. */
  panBy(dxPx: number, dyPx: number): void;
  /**
   * Moves just enough to show a shape clear of the insets. `zoom` also brings it close. `minZoom`
   * shows all of it and brings it only so close, in pixels per centimetre, if it is much further off.
   * Something too large to be seen whole stays where it is while there is enough of it in view,
   * unless `centre` is set.
   *
   * None of this is a move of the user's own: a plot that was whole is so again once nothing is
   * selected, or in Edit mode once that ends.
   */
  reveal(shape: Shape, options?: { zoom?: boolean; minZoom?: number; centre?: boolean }): void;
  /** For the camera on screen at this moment, also in the middle of a gesture. */
  toWorld(screen: Vec): Vec;
  toScreen(world: Vec): Vec;
  /** The world point in the middle of what the insets leave visible. */
  centre(): Vec;
}

// ── Layers ───────────────────────────────────────────────────────────────────

/** What a layer tells about one bed. */
export interface BedLine {
  bedId: string;
  /** 'Alliums in 2026', or a stamp of the kit with a few words after it. */
  words: ReactNode;
}

/** A way of colouring or adding to the map. Export these as `mapLayers` from a feature. */
export interface MapLayer {
  id: string;
  order: number;
  /** Its name in View, and above the map while it is on. */
  label: string;
  /**
   * 'choice' (the default) is a choice in View, one on at a time. 'always' is on whenever the map is
   * shown, for things such as weather, and cannot be chosen.
   */
  kind?: 'choice' | 'always';
  /**
   * Returns what to add to the scene. It is called as a React hook while the layer is on, so it may
   * read data with other hooks. A node with the key of one already in the scene takes its place:
   * `paintBed` makes one that gives a bed's soil another colour, and `bed:<id>:label` is its plate.
   */
  useNodes(scene: Scene): readonly SceneNode[];
  /**
   * Explains every mark in the layer. Always on screen while a 'choice' layer is on, and it takes its
   * height from the plot, so it is one line, such as a `MapKey`.
   */
  Legend?: ComponentType;
  /**
   * The same in words, for the list that stands in for the map: a line for each bed, with the ones
   * to see to first. It is called as a React hook while the layer is chosen there. Undefined while
   * loading.
   */
  useLines?(layout: MapLayout, date: ISODate): readonly BedLine[] | undefined;
  /**
   * What a 'choice' layer leaves of the crops, so that nothing tints the colours it gives the beds:
   * nothing unless set, or plain rows for a layer about the crops themselves. Unless they are
   * 'drawn', trees are outlines too. An 'always' layer never changes the plan.
   */
  crops?: Crops;
  /**
   * Shows how far the roots of every tree and hedge reach while the layer is on. Otherwise only
   * those show that belong to what is selected.
   */
  showsRoots?: boolean;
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
  /**
   * Pressed with a key or by a screen reader, which is about the whole of `hits[0]`. `world` is only
   * the middle of it.
   */
  isByKey?: boolean;
}

export interface MapToolContext extends MapActions {
  getState(): MapState;
  /** With what the layers add to it. */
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
   * The button that switches the tool on. The Plot tab has it in its title bar in View mode. Without
   * an `onPress` it opens `#/plot?tool=<id>`, an address that has the tool on for as long as it is
   * open, so that other screens can lead there and Back leaves it.
   */
  entry?: { label: string; icon: LucideIcon; onPress?(): void };
  /** The mode that the map is in while the address has the tool on. 'view' unless set. */
  mode?: MapState['mode'];
  /**
   * What is tapped opens its sheet with the tool still on. Then its address is
   * `#/plot/bed/<id>?tool=<id>`, and `useToolSwitch` from the shell switches it on and leaves it.
   */
  staysUnderSheets?: boolean;
  /**
   * One line of controls, 48 px high, that is on the Plot tab before the tool is on as well as while
   * it is: above the tabs, or in the title bar where they are beside the page. It stays the same
   * element when it switches its tool on, for the finger that does that.
   */
  Strip?: ComponentType;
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
