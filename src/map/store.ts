/**
 * The map's transient state: where it is looking, what is selected, which mode, layer and date.
 * Nothing here is saved. Screens and features share the one `useMapStore`.
 */
import { create, type StoreApi, type UseBoundStore } from 'zustand';
import { type Camera, panBy, zoomAt } from '../domain/geometry';
import { isDeepEqual } from './equal';
import type { Insets, MapActions, MapState, MapTurn } from './types';
import {
  clearCentre,
  type Frame,
  fitCamera,
  keepOnPlot,
  noInsets,
  type PlotExtent,
  plotToScreen,
  resizeCamera,
  revealCamera,
  screenToPlot,
  toTurned,
  zoomLimits,
} from './view';

/** Whether the map is there to be looked at, in the way that was chosen in View. */
export const isForLooking = ({ mode, toolId }: MapState): boolean =>
  mode === 'date' || (mode === 'view' && toolId === null);

/**
 * The layer that is on the map. Edit mode and a tool that was switched on show the plan itself, and
 * the layer is back after them.
 */
export const shownLayerId = (s: MapState): string | null => (isForLooking(s) ? s.layerId : null);

/** How the picture gets from where it is to `camera`. It swings when it is turned. */
export type CameraMotion = 'jump' | 'ease' | 'glide' | 'swing';

type InsetsByOwner = Readonly<Record<string, Partial<Insets>>>;

/** Used by <PlotMap> and the Plot tab only. */
interface MapInternals {
  plot: PlotExtent;
  motion: CameraMotion;
  /**
   * Who brought the map where it is. If nobody did, it goes home whenever the sheet or the screen
   * changes. If an action did, such as planting, it goes home when nothing is selected any more
   * and nothing is edited.
   */
  placedBy: 'nobody' | 'action' | 'user';
  insetsByOwner: InsetsByOwner;
  /** The same for when nothing is open over the map or beside it. */
  homeInsetsByOwner: InsetsByOwner;
  /** How much of its width the map has given to a panel beside it. */
  panelPx: number;
  /**
   * The whole plot is to be seen beside whatever covers part of the map, as it is while someone
   * chooses how to look at it. Otherwise it keeps its size: see `homeFrame`.
   */
  showsWhole: boolean;
  /** For which screen and which size of plot the way round was last worked out, and what came out. */
  laid: { screen: string; plot: string; turn: MapTurn } | null;
  /** Drafts that are saved, and wait for the stored layout to catch up. */
  settling: readonly string[];
  /** How often someone has moved the map, and not the map itself to show something. */
  moves: number;
  /** A tool has the finger. The map then keeps still for everything but that tool. */
  isHeld: boolean;
  /** How often a finger has let go of something that a tool had. */
  drops: number;
  setPlot(plot: PlotExtent): void;
  setViewport(width: number, height: number, panelPx?: number): void;
  /** Moves the camera after a gesture. */
  moveTo(camera: Camera, motion: CameraMotion): void;
  /** Back to how the map opens. With the sheet up that is larger than `fit`, and part of it hidden. */
  goHome(): void;
  setShowsWhole(showsWhole: boolean): void;
  /** Lets `toWorld` and `toScreen` follow a gesture that the store does not know about yet. */
  setLiveCamera(read: (() => Camera) | null): void;
}

export type MapStoreState = MapState & MapActions & MapInternals;
export type MapStore = UseBoundStore<StoreApi<MapStoreState>>;

const frameOf = (s: MapStoreState): Frame => ({
  plot: s.plot,
  turn: s.turn,
  viewport: s.viewport,
  insets: s.insets,
});

const isMeasured = (s: MapStoreState) => s.viewport.width > 0 && s.viewport.height > 0;

function withOwner(byOwner: InsetsByOwner, owner: string, own: Partial<Insets> | null) {
  const { [owner]: _, ...others } = byOwner;
  return own ? { ...others, [owner]: own } : others;
}

function largestInsets(byOwner: InsetsByOwner): Insets {
  const all = Object.values(byOwner);
  const edge = (side: keyof Insets) => Math.max(0, ...all.map((i) => i[side] ?? 0));
  return { top: edge('top'), right: edge('right'), bottom: edge('bottom'), left: edge('left') };
}

/**
 * The frame that the plot is fitted in until the user moves the map: clear of the controls, but as
 * if there were no sheet over the map and no panel beside it. Those come and go with every tap, and
 * a plot that shrank and grew with them would never sit still. The map moves aside for them
 * instead, just enough to show what is selected.
 */
export function homeFrame(s: MapStoreState): Frame {
  const viewport = { width: s.viewport.width + s.panelPx, height: s.viewport.height };
  return { ...frameOf(s), viewport, insets: largestInsets(s.homeInsetsByOwner) };
}
const homeCamera = (s: MapStoreState): Camera =>
  fitCamera(s.showsWhole ? frameOf(s) : homeFrame(s));

/** The same place at the same zoom on a map that is turned another way. */
function turnedCamera(camera: Camera, before: Frame, after: Frame): Camera {
  const middle = screenToPlot(camera, clearCentre(before), before);
  const { x, y } = toTurned(middle, after.plot, after.turn);
  const at = clearCentre(after);
  const { zoom } = camera;
  return keepOnPlot({ zoom, x: x - at.x / zoom, y: y - at.y / zoom }, after);
}

export function createMapStore(): MapStore {
  let liveCamera: (() => Camera) | null = null;

  return create<MapStoreState>()((set, get) => {
    const camera = () => liveCamera?.() ?? get().camera;

    /** Applies a change to the frame and keeps the view steady, or fitted if it was. */
    const reframe = (change: Partial<MapStoreState>, motion: CameraMotion) => {
      const before = get();
      const after = { ...before, ...change };
      set({
        ...change,
        motion,
        camera: !isMeasured(after)
          ? before.camera
          : before.placedBy === 'nobody' || !isMeasured(before)
            ? homeCamera(after)
            : resizeCamera(before.camera, frameOf(before), frameOf(after)),
      });
    };

    const moved = (camera: Camera, motion: CameraMotion, placedBy: MapInternals['placedBy']) =>
      set({ camera, motion, placedBy, moves: get().moves + 1 });

    /** What an action brought close is done with. In Edit mode the next thing is chosen from there. */
    const goBack = () => {
      const { placedBy, selection, mode, goHome } = get();
      if (placedBy === 'action' && !selection && mode !== 'edit') goHome();
    };

    return {
      camera: { x: 0, y: 0, zoom: 1 },
      viewport: { width: 0, height: 0 },
      insets: noInsets,
      turn: 0,
      mode: 'view',
      selection: null,
      layerId: null,
      hasGrid: true,
      hasNames: false,
      toolId: null,
      date: null,
      drawnDate: null,
      drafts: {},
      plot: { widthCm: 1, heightCm: 1, extent: { x: 0, y: 0, w: 1, h: 1 } },
      motion: 'jump',
      placedBy: 'nobody',
      insetsByOwner: {},
      homeInsetsByOwner: {},
      panelPx: 0,
      showsWhole: false,
      laid: null,
      settling: [],
      moves: 0,
      isHeld: false,
      drops: 0,

      select: (selection) => {
        set({ selection });
        goBack();
      },
      setMode: (mode) => {
        // The day that was chosen in the mode for that goes with it.
        const isOver = get().mode === 'date' && mode !== 'date';
        set({ mode, drawnDate: null, ...(isOver && { date: null }) });
        goBack();
      },
      setLayer: (layerId) => set({ layerId }),
      setGrid: (hasGrid) => set({ hasGrid }),
      setNames: (hasNames) => set({ hasNames }),
      setTool: (toolId) => set({ toolId }),
      setDate: (date) => set({ date }),
      setTurn: (turn, isSeen) => {
        const s = get();
        const after = { ...s, turn };
        const next = () =>
          s.placedBy === 'nobody'
            ? homeCamera(after)
            : turnedCamera(camera(), frameOf(s), frameOf(after));
        const motion = isSeen ? 'swing' : 'jump';
        set({ turn, motion, ...(isMeasured(s) && { camera: next() }) });
      },
      setInsets: (owner, own, atHome = own) => {
        const s = get();
        const insetsByOwner = withOwner(s.insetsByOwner, owner, own);
        const homeInsetsByOwner = withOwner(s.homeInsetsByOwner, owner, atHome);
        const largest = largestInsets(insetsByOwner);
        const change = {
          insetsByOwner,
          homeInsetsByOwner,
          insets: isDeepEqual(largest, s.insets) ? s.insets : largest,
        };
        const isSame =
          change.insets === s.insets &&
          isDeepEqual(largestInsets(homeInsetsByOwner), largestInsets(s.homeInsetsByOwner));
        // A sheet sliding in must not drag the map with it. `reveal` moves it if needed.
        if (isSame || s.placedBy !== 'nobody') set(change);
        else reframe(change, 'ease');
      },
      setDraft: (id, shape) => {
        const { [id]: _, ...drafts } = get().drafts;
        set({
          drafts: shape ? { ...drafts, [id]: shape } : drafts,
          settling: get().settling.filter((other) => other !== id),
        });
      },
      settleDraft: (id) => {
        const { drafts, settling } = get();
        if (drafts[id] && !settling.includes(id)) set({ settling: [...settling, id] });
      },
      clearDrafts: () => set({ drafts: {}, settling: [] }),

      fit: () => moved(fitCamera(frameOf(get())), 'ease', 'nobody'),
      goHome: () => moved(homeCamera(get()), 'ease', 'nobody'),
      setShowsWhole: (showsWhole) => {
        // Whoever has moved the map themselves finds it where they left it.
        if (get().placedBy === 'nobody') reframe({ showsWhole }, 'ease');
        else set({ showsWhole });
      },
      zoomBy: (factor) => {
        const s = get();
        const frame = frameOf(s);
        // From where the last button press was heading, so quick presses add up.
        const next = zoomAt(s.camera, clearCentre(frame), factor, zoomLimits(frame));
        get().moveTo(next, 'ease');
      },
      panBy: (dx, dy) => {
        const s = get();
        const next = panBy(s.camera, dx, dy);
        if (!s.isHeld) return s.moveTo(next, 'ease');
        // Nobody has moved the map: it goes along with what a finger carries. So it is still free to
        // show that thing with room round it when the finger lets go, and all of the plot at the end.
        const placedBy = s.placedBy === 'nobody' ? 'action' : s.placedBy;
        set({ camera: keepOnPlot(next, frameOf(s)), motion: 'ease', placedBy });
      },
      reveal: (shape, options) => {
        const s = get();
        if (s.isHeld) return;
        const next = revealCamera(s.camera, shape, frameOf(s), options);
        if (next === s.camera) return;
        // Moving aside does not count as placing it, so the plot goes back when the sheet has gone.
        const isTaken = next.zoom !== s.camera.zoom && s.placedBy === 'nobody';
        set({ camera: next, motion: 'ease', placedBy: isTaken ? 'action' : s.placedBy });
      },
      toWorld: (p) => screenToPlot(camera(), p, frameOf(get())),
      toScreen: (p) => plotToScreen(camera(), p, frameOf(get())),
      centre: () => screenToPlot(camera(), clearCentre(frameOf(get())), frameOf(get())),

      setPlot: (plot) => {
        if (!isDeepEqual(plot, get().plot)) reframe({ plot }, 'jump');
      },
      setViewport: (width, height, panelPx = 0) => {
        const s = get();
        const { viewport } = s;
        const change = { viewport: { width, height }, panelPx };
        const isSameHeight = height === viewport.height;
        if (isSameHeight && width === viewport.width && panelPx === s.panelPx) return;
        // A panel sliding in must not drag the map with it, as a sheet does not.
        const isPanel = isSameHeight && width + panelPx === viewport.width + s.panelPx;
        if (isPanel && s.placedBy !== 'nobody') set(change);
        else reframe(change, isPanel ? 'ease' : 'jump');
      },
      moveTo: (next, motion) => moved(keepOnPlot(next, frameOf(get())), motion, 'user'),
      setLiveCamera: (read) => {
        liveCamera = read;
      },
    };
  });
}

export const useMapStore: MapStore = createMapStore();
