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

/** The layer that is on the map. Edit mode shows the plan itself, and the layer is back after it. */
export const shownLayerId = ({ mode, layerId }: MapState): string | null =>
  mode === 'edit' ? null : layerId;

/** How the picture gets from where it is to `camera`. */
export type CameraMotion = 'jump' | 'ease' | 'glide';

/** Used by <PlotMap> and the Plot tab only. */
interface MapInternals {
  plot: PlotExtent;
  motion: CameraMotion;
  /**
   * Who brought the map where it is. If nobody did, it goes home whenever the sheet or the screen
   * changes. If an action did, such as planting, it goes home when nothing is selected any more.
   */
  placedBy: 'nobody' | 'action' | 'user';
  insetsByOwner: Readonly<Record<string, Partial<Insets>>>;
  /** How much of its width the map has given to a panel beside it. */
  panelPx: number;
  /** For which screen and plot the way round was last worked out, and what came out. */
  laid: { by: string; turn: MapTurn } | null;
  setPlot(plot: PlotExtent): void;
  setViewport(width: number, height: number, panelPx?: number): void;
  /** Moves the camera after a gesture. */
  moveTo(camera: Camera, motion: CameraMotion): void;
  /** Back to how the map opens. With the sheet up that is larger than `fit`, and part of it hidden. */
  goHome(): void;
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

function largestInsets(byOwner: MapInternals['insetsByOwner']): Insets {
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
  const { sheet: _, ...lasting } = s.insetsByOwner;
  const viewport = { width: s.viewport.width + s.panelPx, height: s.viewport.height };
  return { ...frameOf(s), viewport, insets: largestInsets(lasting) };
}
const homeCamera = (s: MapStoreState): Camera => fitCamera(homeFrame(s));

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

    return {
      camera: { x: 0, y: 0, zoom: 1 },
      viewport: { width: 0, height: 0 },
      insets: noInsets,
      turn: 0,
      mode: 'view',
      selection: null,
      layerId: null,
      toolId: null,
      date: null,
      drafts: {},
      plot: { widthCm: 1, heightCm: 1, extent: { x: 0, y: 0, w: 1, h: 1 } },
      motion: 'jump',
      placedBy: 'nobody',
      insetsByOwner: {},
      panelPx: 0,
      laid: null,

      select: (selection) => {
        set({ selection });
        if (!selection && get().placedBy === 'action') get().goHome();
      },
      setMode: (mode) => set({ mode }),
      setLayer: (layerId) => set({ layerId }),
      setTool: (toolId) => set({ toolId }),
      setDate: (date) => set({ date }),
      setTurn: (turn) => {
        const s = get();
        const after = { ...s, turn };
        const next = () =>
          s.placedBy === 'nobody'
            ? homeCamera(after)
            : turnedCamera(camera(), frameOf(s), frameOf(after));
        set({ turn, motion: 'jump', ...(isMeasured(s) && { camera: next() }) });
      },
      setInsets: (owner, own) => {
        const { [owner]: _, ...others } = get().insetsByOwner;
        const insetsByOwner = own ? { ...others, [owner]: own } : others;
        const insets = largestInsets(insetsByOwner);
        const s = get();
        const isSame = (Object.keys(insets) as (keyof Insets)[]).every(
          (side) => insets[side] === s.insets[side],
        );
        if (isSame) {
          set({ insetsByOwner });
        } else if (s.placedBy === 'nobody') {
          reframe({ insetsByOwner, insets }, 'ease');
        } else {
          // A sheet sliding in must not drag the map with it. `reveal` moves it if needed.
          set({ insetsByOwner, insets });
        }
      },
      setDraft: (id, shape) => {
        const { [id]: _, ...drafts } = get().drafts;
        set({ drafts: shape ? { ...drafts, [id]: shape } : drafts });
      },
      clearDrafts: () => set({ drafts: {} }),

      fit: () => {
        const camera = fitCamera(frameOf(get()));
        set({ camera, motion: 'ease', placedBy: 'nobody' });
      },
      goHome: () => set({ camera: homeCamera(get()), motion: 'ease', placedBy: 'nobody' }),
      zoomBy: (factor) => {
        const s = get();
        const frame = frameOf(s);
        // From where the last button press was heading, so quick presses add up.
        const next = zoomAt(s.camera, clearCentre(frame), factor, zoomLimits(frame));
        get().moveTo(next, 'ease');
      },
      panBy: (dx, dy) => get().moveTo(panBy(get().camera, dx, dy), 'ease'),
      reveal: (shape, options) => {
        const s = get();
        const next = revealCamera(s.camera, shape, frameOf(s), options);
        if (next === s.camera) return;
        // Moving aside does not count as placing it, so the plot goes back when the sheet has gone.
        const isTaken = options?.zoom && s.placedBy === 'nobody';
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
      moveTo: (next, motion) => {
        set({ camera: keepOnPlot(next, frameOf(get())), motion, placedBy: 'user' });
      },
      setLiveCamera: (read) => {
        liveCamera = read;
      },
    };
  });
}

export const useMapStore: MapStore = createMapStore();
