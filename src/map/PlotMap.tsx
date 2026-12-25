/** The plot, to scale: pan, pinch, tap to select. Everything else plugs in (see types.ts). */
import {
  type KeyboardEvent,
  memo,
  type ReactNode,
  startTransition,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useShallow } from 'zustand/shallow';
import { centroid, type Vec } from '../domain/geometry';
import type { ISODate } from '../domain/types';
import { isDeepEqual } from './equal';
import { hitTest, nextSelection, selectable, shapeById, shapeOf } from './hit-test';
import { SceneView } from './SceneView';
import { createSceneBuilder, mergeLooks, withDrafts, withExtraNodes } from './scene';
import { type MapStore, shownLayerId, useMapStore } from './store';
import { createSurface, overscan, type Surface } from './surface';
import type {
  MapActions,
  MapLayer,
  MapLayout,
  MapPointer,
  MapSource,
  MapTap,
  MapTarget,
  MapTool,
  MapToolContext,
  Scene,
  SceneNode,
} from './types';
import { extentOf } from './view';
import './map.css';

export interface PlotMapProps {
  layout: MapLayout;
  /** Drawn unless the season scrubber has picked another date. */
  today: ISODate;
  sources?: readonly MapSource[];
  layers?: readonly MapLayer[];
  tools?: readonly MapTool[];
  /**
   * A long press that no tool used, on something selectable. It does not select it. `at` is a point
   * in the window.
   */
  onLongPress?(target: MapTarget, at: Vec): void;
  /**
   * The map ends at the right edge of the window. A panel that opens there takes some of its width,
   * and the plot keeps its size meanwhile.
   */
  isAtEdge?: boolean;
  /** False draws the ground in flat colours, without printed marks that say nothing. */
  hasTextures?: boolean;
  /** Controls drawn over the map. */
  children?: ReactNode;
  className?: string;
  /** For galleries and tests; screens share the default one. */
  store?: MapStore;
}

type Looks = ReturnType<MapSource['useLooks']>;

const none: readonly never[] = [];
const PAN_STEP_PX = 80;

export function PlotMap({
  layout: stored,
  today,
  sources = none,
  layers = none,
  tools = none,
  onLongPress,
  isAtEdge = false,
  hasTextures = true,
  children,
  className = '',
  store = useMapStore,
}: PlotMapProps) {
  const drafts = store((s) => s.drafts);
  const settling = store((s) => s.settling);
  const drops = store((s) => s.drops);
  const date = store((s) => s.date) ?? today;
  const layerId = store(shownLayerId);
  const mode = store((s) => s.mode);
  const hasGrid = store((s) => s.hasGrid);
  const turn = store((s) => s.turn);
  const viewport = store((s) => s.viewport);
  const selection = store((s) => s.selection);
  const insets = store((s) => s.insets);
  const [zoom, setZoom] = useState(() => store.getState().camera.zoom);

  const layout = useMemo(() => withDrafts(stored, drafts), [stored, drafts]);

  // A saved draft goes when the stored layout has its shape. It also goes when that layout changes
  // in another way, because the save is in it by then and something else has happened since.
  const settledIn = useRef(new Map<string, MapLayout>());
  useLayoutEffect(() => {
    for (const id of settledIn.current.keys()) {
      if (!settling.includes(id)) settledIn.current.delete(id);
    }
    for (const id of settling) {
      const since = settledIn.current.get(id);
      const isDrawn = isDeepEqual(shapeById(stored, id), store.getState().drafts[id]);
      if (isDrawn || (since && since !== stored)) store.getState().setDraft(id, null);
      else settledIn.current.set(id, stored);
    }
  }, [store, stored, settling]);

  // Sources and layers are hooks, so each runs in a component of its own and reports back.
  const [looks, reportLooks] = useReports<Looks>();
  const [extras, reportNodes] = useReports<readonly SceneNode[]>();
  const orderedSources = useMemo(() => [...sources].sort(byOrder), [sources]);
  const merged = useMemo(
    () => mergeLooks(orderedSources.map((s) => looks[s.id] ?? {})),
    [orderedSources, looks],
  );
  const activeLayers = useMemo(
    () => layers.filter((l) => l.kind === 'always' || l.id === layerId).sort(byOrder),
    [layers, layerId],
  );

  // Only the layer that was chosen says what is left of the crops.
  const chosen = activeLayers.find((l) => l.kind !== 'always');
  const crops = chosen ? (chosen.crops ?? 'none') : 'drawn';
  const [buildScene] = useState(createSceneBuilder);
  const scene = useMemo(
    () => buildScene({ layout, stored, ...merged, date, crops, hasTextures }),
    [buildScene, layout, stored, merged, date, crops, hasTextures],
  );
  const nodes = useMemo(
    () =>
      withExtraNodes(
        scene.nodes,
        activeLayers.flatMap((l) => extras[l.id] ?? none),
      ),
    [scene, activeLayers, extras],
  );

  const orderedTools = useMemo(() => [...tools].sort(byOrder), [tools]);
  const activeTools = store(useShallow((s) => orderedTools.filter((t) => t.isActive(s))));

  // ── Touch ────────────────────────────────────────────────────────────────

  /** What was last drawn and passed in, for listeners that are attached once. */
  const latest = useRef({ scene, nodes, zoom, orderedTools, onLongPress });
  useLayoutEffect(() => {
    latest.current = { scene, nodes, zoom, orderedTools, onLongPress };
  });

  const context = useCallback((): MapToolContext => {
    const { scene, nodes } = latest.current;
    const s = store.getState();
    const zoomNow = () => {
      const [a, b] = [s.toScreen({ x: 0, y: 0 }), s.toScreen({ x: 100, y: 0 })];
      return Math.hypot(b.x - a.x, b.y - a.y) / 100;
    };
    return {
      ...s,
      getState: store.getState,
      scene: { ...scene, nodes },
      zoom: zoomNow,
      hitTest: (at, kinds) =>
        hitTest(kinds ? scene.layout : selectable(scene.layout, s.mode), at, zoomNow(), kinds),
    };
  }, [store]);

  const toolsNow = useCallback(
    () => latest.current.orderedTools.filter((t) => t.isActive(store.getState())),
    [store],
  );

  const root = useRef<HTMLDivElement>(null);
  const table = useRef<HTMLDivElement>(null);
  const paper = useRef<HTMLDivElement>(null);
  const group = useRef<SVGGElement>(null);
  const surface = useRef<Surface>(null);

  useLayoutEffect(() => {
    store.getState().setPlot(extentOf(stored));
  }, [store, stored]);

  useLayoutEffect(() => {
    const el = root.current;
    if (!el || !table.current || !paper.current || !group.current) return;
    const measure = () => {
      const page = document.documentElement;
      // A phone on its side keeps a strip there for itself, with a panel and without one.
      const own = Number.parseFloat(getComputedStyle(page).getPropertyValue('--safe-right')) || 0;
      const edge = page.clientWidth - own;
      const panelPx = isAtEdge ? edge - el.getBoundingClientRect().right : 0;
      store
        .getState()
        .setViewport(el.clientWidth, el.clientHeight, Math.max(0, Math.round(panelPx)));
    };
    measure();

    let owner: MapTool | null = null;
    /** What a double tap goes to, from its first tap; null when a tool used that one. */
    let first: { target: MapTarget | undefined; zoom: number; isNext: boolean } | null = null;
    /** What the last double tap brought close, and how close that was. */
    let near: { target: MapTarget; zoom: number } | null = null;
    const tapAt = (at: Vec): MapTap => {
      const ctx = context();
      const world = ctx.toWorld(at);
      return { screen: at, world, hits: ctx.hitTest(world) };
    };
    const parts = { root: el, table: table.current, paper: paper.current, group: group.current };
    const made = createSurface(parts, store, {
      toolPointer(event: MapPointer) {
        const ctx = context();
        if (event.type === 'down') {
          owner = toolsNow().find((t) => t.onPointer?.(event, ctx)) ?? null;
          store.setState({ isHeld: owner !== null });
          return owner !== null;
        }
        owner?.onPointer?.(event, ctx);
        if (event.type !== 'move') {
          owner = null;
          // After a cancelled one the finger may be busy moving the map.
          const { drops } = store.getState();
          store.setState({ isHeld: false, drops: event.type === 'up' ? drops + 1 : drops });
        }
        return true;
      },
      tap(at) {
        const tap = tapAt(at);
        const ctx = context();
        first = null;
        if (toolsNow().some((t) => t.onTap?.(tap, ctx))) return;
        const { selection, camera, placedBy } = store.getState();
        const target = tap.hits.find((h) => isDeepEqual(h, selection)) ?? tap.hits[0];
        const last = selection ?? near?.target;
        // On a map that is close to one thing already, a double tap on another goes on to that.
        const isNext = placedBy !== 'nobody' && last !== undefined && !isDeepEqual(target, last);
        first = { target, zoom: camera.zoom, isNext };
        ctx.select(nextSelection(tap.hits, selection));
      },
      doubleTap(at, isHeld) {
        const ctx = context();
        if (!first) {
          // To a tool, two quick taps are two taps, unless the second was not on the map.
          if (isHeld) return;
          const tap = tapAt(at);
          if (toolsNow().some((t) => t.onTap?.(tap, ctx))) return;
          first = { target: tap.hits[0], zoom: store.getState().camera.zoom, isNext: false };
        }
        // The first tap may have moved the selection on to what is beneath, or opened a sheet and
        // set the map moving. The thing to go to is what was under the finger before that.
        const { target, zoom, isNext } = first;
        const shape = target && shapeOf(latest.current.scene.layout, target);
        if (target) ctx.select(target);
        if (shape) ctx.reveal(shape, { zoom: true });
        const { camera, goHome, moveTo } = store.getState();
        // A sheet that has come or gone since the last time leaves another amount of room for it.
        const close = near && isDeepEqual(near.target, target) ? near.zoom : camera.zoom;
        if (target && shape && (isNext || zoom < close * 0.92)) {
          near = { target, zoom: camera.zoom };
          moveTo(camera, 'ease'); // the user's own move, so it outlasts the sheet
        } else {
          near = null;
          goHome(); // out to the whole plot, as it was before
          if (shape) ctx.reveal(shape);
        }
      },
      longPress(at, isTaken) {
        const tap = tapAt(at);
        const ctx = context();
        if (toolsNow().some((t) => t.onLongPress?.(tap, ctx))) return true;
        const target = tap.hits[0];
        const { onLongPress } = latest.current;
        const { mode, toolId } = store.getState();
        // The quick actions belong to the plot as it is when nobody is working on it.
        if (!onLongPress || isTaken || !target || mode === 'edit' || toolId !== null) return false;
        navigator.vibrate?.(10);
        const { left, top } = el.getBoundingClientRect();
        onLongPress(target, { x: at.x + left, y: at.y + top });
        return true;
      },
      // Until React is done the picture looks as it did while it moved, so it can take its time.
      rest(zoom) {
        startTransition(() => setZoom(zoom));
        return zoom !== latest.current.zoom;
      },
    });
    surface.current = made;
    setZoom(store.getState().camera.zoom); // at once, before the first picture is seen

    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => {
      observer.disconnect();
      made.destroy();
      surface.current = null;
      store.setState({ isHeld: false });
    };
  }, [store, context, toolsNow, isAtEdge]);

  // The picture's size follows the screen's, so it has to be placed again once React has drawn it.
  // It is another picture then, so its names are fitted to it before anyone sees it.
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when the size or turn changes
  useLayoutEffect(() => {
    const { camera, motion } = store.getState();
    if (motion === 'jump' || motion === 'swing') setZoom(camera.zoom);
    surface.current?.repaint();
  }, [store, viewport, turn]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when text has its new size
  useLayoutEffect(() => surface.current?.sharpen(), [zoom]);

  const reveal = useCallback(
    (target: MapTarget, options?: Parameters<MapActions['reveal']>[1]) => {
      const shape = shapeOf(latest.current.scene.layout, target);
      if (shape) store.getState().reveal(shape, options);
    },
    [store],
  );
  const onFocus = useCallback((target: MapTarget) => reveal(target, { centre: true }), [reveal]);
  const onPress = useCallback(
    (target: MapTarget) => {
      const ctx = context();
      const shape = shapeOf(latest.current.scene.layout, target);
      if (!shape) return;
      const world = centroid(shape);
      const tap = { screen: ctx.toScreen(world), world, hits: [target], isByKey: true };
      if (!toolsNow().some((t) => t.onTap?.(tap, ctx))) ctx.select(target);
    },
    [context, toolsNow],
  );

  // Keep the selection in sight when it changes, when a sheet covers part of the map, when the map
  // changes size or is turned, and when a finger lets go of something.
  // biome-ignore lint/correctness/useExhaustiveDependencies: not when the shape itself is edited
  useEffect(() => {
    if (selection) reveal(selection);
  }, [reveal, selection?.kind, selection?.id, insets, viewport, turn, drops]);

  function onKeyDown(e: KeyboardEvent) {
    const ctx = context();
    if (toolsNow().some((t) => t.onKey?.(e.nativeEvent, ctx))) {
      e.preventDefault();
      return;
    }
    const { selection } = ctx.getState();
    const actions: Record<string, (() => void) | null> = {
      ArrowLeft: () => ctx.panBy(PAN_STEP_PX, 0),
      ArrowRight: () => ctx.panBy(-PAN_STEP_PX, 0),
      ArrowUp: () => ctx.panBy(0, PAN_STEP_PX),
      ArrowDown: () => ctx.panBy(0, -PAN_STEP_PX),
      '+': () => ctx.zoomBy(1.4),
      '=': () => ctx.zoomBy(1.4),
      '-': () => ctx.zoomBy(1 / 1.4),
      '0': () => ctx.fit(),
      // With nothing to let go of, it is for whatever else is open.
      Escape: selection && (() => ctx.select(null)),
    };
    const action = e.ctrlKey || e.metaKey || e.altKey ? null : actions[e.key];
    if (!action) return;
    e.preventDefault();
    action();
  }

  const targets = useMemo(() => selectable(layout, mode), [layout, mode]);
  const size = {
    width: viewport.width + overscan(viewport.width, viewport.height) * 2,
    height: viewport.height + overscan(viewport.width, viewport.height) * 2,
  };
  const pad = overscan(viewport.width, viewport.height);

  return (
    <div className={`map-root ${className}`}>
      {orderedSources.map((source) => (
        <SourceHost
          key={source.id}
          source={source}
          layout={stored}
          date={date}
          onReport={reportLooks}
        />
      ))}
      {activeLayers.map((layer) => (
        <LayerHost key={layer.id} layer={layer} scene={scene} onReport={reportNodes} />
      ))}
      {/* biome-ignore lint/a11y/useSemanticElements: a map is not a set of form fields */}
      <div
        ref={root}
        className="map-surface"
        role="group"
        aria-label={`Map of ${stored.plot.name}`}
        // Two quick taps bring something close, so the shell must not take the second for a slip.
        data-own-taps
        // biome-ignore lint/a11y/noNoninteractiveTabindex: arrow keys pan it and + and - zoom it
        tabIndex={0}
        onKeyDown={onKeyDown}
      >
        <div ref={table} className="map-table">
          <div ref={paper} className="map-paper" style={{ left: -pad, top: -pad }}>
            <SceneView
              ref={group}
              {...size}
              nodes={nodes}
              layout={targets}
              scene={scene}
              zoom={zoom}
              turn={turn}
              mode={mode}
              hasGrid={hasGrid || mode === 'edit'}
              selection={selection}
              onPress={onPress}
              onFocus={onFocus}
            >
              {activeTools.map(
                ({ id, WorldOverlay }) =>
                  WorldOverlay && <WorldOverlay key={id} scene={scene} zoom={zoom} />,
              )}
            </SceneView>
          </div>
        </div>
      </div>
      {activeTools.map(
        ({ id, ScreenOverlay }) =>
          ScreenOverlay && (
            <div key={id} className="map-overlay">
              <ScreenOverlay scene={scene} />
            </div>
          ),
      )}
      {children}
    </div>
  );
}

const byOrder = (a: { order: number }, b: { order: number }) => a.order - b.order;

// ── Running plug-ins' hooks ──────────────────────────────────────────────────

/** Results by id, updated only when they really changed. */
function useReports<T>(): [Readonly<Record<string, T>>, (id: string, value: T | null) => void] {
  const [reports, setReports] = useState<Readonly<Record<string, T>>>({});
  const report = useCallback((id: string, value: T | null) => {
    setReports((before) => {
      if (value === null) {
        const { [id]: _, ...others } = before;
        return others;
      }
      return isDeepEqual(before[id], value) ? before : { ...before, [id]: value };
    });
  }, []);
  return [reports, report];
}

const SourceHost = memo(function SourceHost({
  source,
  layout,
  date,
  onReport,
}: {
  source: MapSource;
  layout: MapLayout;
  date: ISODate;
  onReport(id: string, looks: Looks | null): void;
}) {
  const looks = source.useLooks(layout, date);
  useLayoutEffect(() => onReport(source.id, looks), [onReport, source.id, looks]);
  useEffect(() => () => onReport(source.id, null), [onReport, source.id]);
  return null;
});

const LayerHost = memo(function LayerHost({
  layer,
  scene,
  onReport,
}: {
  layer: MapLayer;
  scene: Scene;
  onReport(id: string, nodes: readonly SceneNode[] | null): void;
}) {
  const nodes = layer.useNodes(scene);
  useLayoutEffect(() => onReport(layer.id, nodes), [onReport, layer.id, nodes]);
  useEffect(() => () => onReport(layer.id, null), [onReport, layer.id]);
  return null;
});
