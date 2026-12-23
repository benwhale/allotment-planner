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
import type { Vec } from '../domain/geometry';
import type { ISODate } from '../domain/types';
import { isDeepEqual } from './equal';
import { hitTest, nextSelection, selectable, shapeOf } from './hit-test';
import { SceneView } from './SceneView';
import { buildScene, mergeLooks, reuseNodes, withDrafts, withExtraNodes } from './scene';
import { type MapStore, useMapStore } from './store';
import { createSurface, overscan, type Surface } from './surface';
import type {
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
  /** A long press that no tool used, on something selectable; `at` is a point in the window. */
  onLongPress?(target: MapTarget, at: Vec): void;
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
  children,
  className = '',
  store = useMapStore,
}: PlotMapProps) {
  const drafts = store((s) => s.drafts);
  const date = store((s) => s.date) ?? today;
  const layerId = store((s) => s.layerId);
  const mode = store((s) => s.mode);
  const turn = store((s) => s.turn);
  const viewport = store((s) => s.viewport);
  const selection = store((s) => s.selection);
  const insets = store((s) => s.insets);
  const [zoom, setZoom] = useState(() => store.getState().camera.zoom);

  const layout = useMemo(() => withDrafts(stored, drafts), [stored, drafts]);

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

  const lastNodes = useRef<ReadonlyMap<string, SceneNode>>(new Map());
  const scene = useMemo(() => {
    const next = buildScene({ layout, plants: merged.plants, bedLooks: merged.bedLooks, date });
    return { ...next, nodes: reuseNodes(lastNodes.current, next.nodes) };
  }, [layout, merged, date]);
  useEffect(() => {
    lastNodes.current = new Map(scene.nodes.map((n) => [n.key, n]));
  }, [scene]);
  const nodes = useMemo(
    () =>
      withExtraNodes(
        scene.nodes,
        activeLayers.flatMap((l) => extras[l.id] ?? none),
      ),
    [scene, activeLayers, extras],
  );
  const isFaded = activeLayers.some((l) => l.fadesPlot ?? l.kind !== 'always');

  const orderedTools = useMemo(() => [...tools].sort(byOrder), [tools]);
  const activeTools = store(useShallow((s) => orderedTools.filter((t) => t.isActive(s))));

  // ── Touch ────────────────────────────────────────────────────────────────

  /** The latest props and scene, for listeners that are attached once. */
  const latest = useRef({ scene, orderedTools, onLongPress });
  useLayoutEffect(() => {
    latest.current = { scene, orderedTools, onLongPress };
  });

  const context = useCallback((): MapToolContext => {
    const { scene } = latest.current;
    const s = store.getState();
    const zoomNow = () => {
      const [a, b] = [s.toScreen({ x: 0, y: 0 }), s.toScreen({ x: 100, y: 0 })];
      return Math.hypot(b.x - a.x, b.y - a.y) / 100;
    };
    return {
      ...s,
      getState: store.getState,
      scene,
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
  const paper = useRef<HTMLDivElement>(null);
  const group = useRef<SVGGElement>(null);
  const surface = useRef<Surface>(null);

  useLayoutEffect(() => {
    store.getState().setPlot(extentOf(stored));
  }, [store, stored]);

  useLayoutEffect(() => {
    const el = root.current;
    if (!el || !paper.current || !group.current) return;
    const measure = () => store.getState().setViewport(el.clientWidth, el.clientHeight);
    measure();

    let owner: MapTool | null = null;
    /** What the last tap selected; undefined when a tool used it. */
    let tapped: MapTarget | null | undefined;
    const tapAt = (at: Vec): MapTap => {
      const ctx = context();
      const world = ctx.toWorld(at);
      return { screen: at, world, hits: ctx.hitTest(world) };
    };
    const made = createSurface({ root: el, paper: paper.current, group: group.current }, store, {
      toolPointer(event: MapPointer) {
        const ctx = context();
        if (event.type === 'down') {
          owner = toolsNow().find((t) => t.onPointer?.(event, ctx)) ?? null;
          return owner !== null;
        }
        owner?.onPointer?.(event, ctx);
        if (event.type !== 'move') owner = null;
        return true;
      },
      tap(at) {
        const tap = tapAt(at);
        const ctx = context();
        tapped = undefined;
        if (toolsNow().some((t) => t.onTap?.(tap, ctx))) return;
        tapped = nextSelection(tap.hits, store.getState().selection);
        ctx.select(tapped);
      },
      doubleTap(at) {
        // The first tap may have opened a sheet and set the map moving, so what is under the finger
        // now can be something else: go to what that tap selected.
        const target = tapped === undefined ? tapAt(at).hits[0] : tapped;
        const s = store.getState();
        const shape = target && shapeOf(latest.current.scene.layout, target);
        const before = s.camera;
        if (shape) s.reveal(shape, { zoom: true });
        // Already there, or nothing to go to: back out to the whole plot.
        if (!shape || isNearly(before.zoom, store.getState().camera.zoom)) s.fit();
      },
      longPress(at, isTaken) {
        const tap = tapAt(at);
        const ctx = context();
        if (toolsNow().some((t) => t.onLongPress?.(tap, ctx))) return true;
        const target = tap.hits[0];
        if (isTaken || !target || store.getState().mode === 'edit') return false;
        ctx.select(target);
        navigator.vibrate?.(10);
        const { left, top } = el.getBoundingClientRect();
        latest.current.onLongPress?.(target, { x: at.x + left, y: at.y + top });
        return true;
      },
      // The picture has just been painted at its new scale with the old sizes of text, which looks
      // the same as the frame before, so React can take its time over the new ones.
      painted: (zoom) => startTransition(() => setZoom(zoom)),
    });
    surface.current = made;
    setZoom(store.getState().camera.zoom); // at once, before the first picture is seen

    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => {
      observer.disconnect();
      made.destroy();
      surface.current = null;
    };
  }, [store, context, toolsNow]);

  // The picture's size follows the screen's, so it has to be placed again once React has drawn it.
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when the size or turn changes
  useLayoutEffect(() => surface.current?.repaint(), [viewport, turn]);

  // Keep the selection in sight when it changes or when a sheet covers part of the map.
  // biome-ignore lint/correctness/useExhaustiveDependencies: not when the shape itself is edited
  useEffect(() => {
    if (!selection) return;
    const shape = shapeOf(latest.current.scene.layout, selection);
    if (shape) store.getState().reveal(shape);
  }, [store, selection?.kind, selection?.id, insets]);

  function onKeyDown(e: KeyboardEvent) {
    const ctx = context();
    if (toolsNow().some((t) => t.onKey?.(e.nativeEvent, ctx))) {
      e.preventDefault();
      return;
    }
    const actions: Record<string, () => void> = {
      ArrowLeft: () => ctx.panBy(PAN_STEP_PX, 0),
      ArrowRight: () => ctx.panBy(-PAN_STEP_PX, 0),
      ArrowUp: () => ctx.panBy(0, PAN_STEP_PX),
      ArrowDown: () => ctx.panBy(0, -PAN_STEP_PX),
      '+': () => ctx.zoomBy(1.4),
      '=': () => ctx.zoomBy(1.4),
      '-': () => ctx.zoomBy(1 / 1.4),
      '0': () => ctx.fit(),
      Escape: () => ctx.select(null),
    };
    const action = e.ctrlKey || e.metaKey || e.altKey ? undefined : actions[e.key];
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
        // biome-ignore lint/a11y/noNoninteractiveTabindex: arrow keys pan it and + and - zoom it
        tabIndex={0}
        onKeyDown={onKeyDown}
      >
        <div ref={paper} className="map-paper" style={{ left: -pad, top: -pad }}>
          <SceneView
            ref={group}
            {...size}
            nodes={nodes}
            layout={targets}
            bedLooks={scene.bedLooks}
            zoom={zoom}
            turn={turn}
            isFaded={isFaded}
            selection={selection}
            onSelect={store.getState().select}
          >
            {activeTools.map(
              ({ id, WorldOverlay }) => WorldOverlay && <WorldOverlay key={id} zoom={zoom} />,
            )}
          </SceneView>
        </div>
      </div>
      {activeTools.map(
        ({ id, ScreenOverlay }) =>
          ScreenOverlay && (
            <div key={id} className="map-overlay">
              <ScreenOverlay />
            </div>
          ),
      )}
      {children}
    </div>
  );
}

const byOrder = (a: { order: number }, b: { order: number }) => a.order - b.order;
const isNearly = (a: number, b: number) => Math.abs(a / b - 1) < 0.08;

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
