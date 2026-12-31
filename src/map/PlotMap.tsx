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
  useTransition,
} from 'react';
import { useShallow } from 'zustand/shallow';
import { layoutOn } from '../domain/beds';
import { centroid, type Vec } from '../domain/geometry';
import type { ISODate } from '../domain/types';
import type { LengthUnit } from '../ui/format';
import { isDeepEqual } from './equal';
import { HoverName } from './HoverName';
import { hitTest, nextSelection, selectable, shapeById, shapeOf } from './hit-test';
import { type DrawAt, Ruler } from './Ruler';
import { SceneView } from './SceneView';
import { createSceneBuilder, mergeLooks, spokenWords, withDrafts, withExtraNodes } from './scene';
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
  /**
   * Whether a column stands beside it for good, as on a computer. That is no panel that comes and
   * goes: the plot is laid out in the room that is left.
   */
  isBesidePanel?: boolean;
  /** False draws the ground in flat colours, without printed marks that say nothing. */
  hasTextures?: boolean;
  /** What the rulers count in. */
  unit?: LengthUnit;
  /** Controls drawn over the map. */
  children?: ReactNode;
  className?: string;
  /** For galleries and tests; screens share the default one. */
  store?: MapStore;
}

/** What a source says of a day. */
interface Told {
  date: ISODate;
  looks: ReturnType<MapSource['useLooks']>;
}

/** What a layer adds to a scene. */
interface Added {
  scene: Scene;
  nodes: readonly SceneNode[];
}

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
  isBesidePanel = false,
  hasTextures = true,
  unit = 'm',
  children,
  className = '',
  store = useMapStore,
}: PlotMapProps) {
  const drafts = store((s) => s.drafts);
  const settling = store((s) => s.settling);
  const drops = store((s) => s.drops);
  const layerId = store(shownLayerId);
  const mode = store((s) => s.mode);
  const date = useFollowing(store((s) => s.date) ?? today, mode === 'date');
  // Who looks at another day sees the beds as they lay then. Sketching a season is on another day too,
  // but is work on the beds as they are, and so is giving a crop its ground.
  const toolId = store((s) => s.toolId);
  const isThen =
    mode === 'date' && !tools.some((tool) => tool.id === toolId && tool.mode !== 'date');
  const hasGrid = store((s) => s.hasGrid) || mode === 'edit';
  const hasNames = store((s) => s.hasNames);
  const turn = store((s) => s.turn);
  const viewport = store((s) => s.viewport);
  const selection = store((s) => s.selection);
  const insets = store((s) => s.insets);
  const [zoom, setZoom] = useState(() => store.getState().camera.zoom);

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

  // Sources and layers are hooks, so each runs in a component of its own and reports back. All of
  // them do before the browser paints, and only then is the picture drawn, once.
  const canWait = useCallback(() => store.getState().mode === 'date', [store]);
  const [told, reportLooks] = useReports<Told>(isDeepEqual, canWait);
  const [added, reportNodes] = useReports<Added>(isSameAdded, canWait);
  const orderedSources = useMemo(() => [...sources].sort(byOrder), [sources]);
  const first = orderedSources[0];
  const toldOf = (first && told[first.id]?.date) ?? date;
  const shown = useWhole(
    useMemo(
      () => ({
        date: toldOf,
        ...mergeLooks(orderedSources.map((s) => told[s.id]?.looks ?? {})),
      }),
      [orderedSources, told, toldOf],
    ),
    orderedSources.every((s) => told[s.id]?.date === toldOf),
  );
  const storedThen = isThen ? layoutOn(stored, shown.date) : stored;
  const layout = useMemo(() => withDrafts(storedThen, drafts), [storedThen, drafts]);
  const activeLayers = useMemo(
    () => layers.filter((l) => l.kind === 'always' || l.id === layerId).sort(byOrder),
    [layers, layerId],
  );

  // Only the layer that was chosen says what is left of the crops.
  const chosen = activeLayers.find((l) => l.kind !== 'always');
  const crops = chosen ? (chosen.crops ?? 'none') : 'drawn';
  const [buildScene] = useState(createSceneBuilder);
  const bare = useMemo(
    () => buildScene({ layout, stored: storedThen, ...shown, crops, hasTextures }),
    [buildScene, layout, storedThen, shown, crops, hasTextures],
  );
  const { scene, nodes } = useWhole(
    useMemo(
      () => ({
        scene: bare,
        nodes: withExtraNodes(
          bare.nodes,
          activeLayers.flatMap((l) => added[l.id]?.nodes ?? none),
        ),
      }),
      [bare, activeLayers, added],
    ),
    activeLayers.every((l) => added[l.id]?.scene === bare),
  );

  // Before the browser paints, so that the words about a day come with its picture.
  useLayoutEffect(() => {
    if (mode === 'date') store.setState({ drawnDate: scene.date });
  }, [store, mode, scene.date]);

  const orderedTools = useMemo(() => [...tools].sort(byOrder), [tools]);
  const activeTools = store(useShallow((s) => orderedTools.filter((t) => t.isActive(s))));

  // ── Touch ────────────────────────────────────────────────────────────────

  /**
   * What was last drawn and passed in, for listeners that are attached once. The layout is there
   * before the picture of it is whole: what was added just now can be selected and shown at once.
   */
  const latest = useRef({ scene: bare, nodes, zoom, orderedTools, onLongPress });
  useLayoutEffect(() => {
    latest.current = { scene: bare, nodes, zoom, orderedTools, onLongPress };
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
  const drawRulerAt = useRef<DrawAt>(null);
  const measureNow = useRef<() => void>(null);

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
      const standing = document.querySelector<HTMLElement>('[data-standing-column]');
      const edge = page.clientWidth - own - (standing?.offsetWidth ?? 0);
      const panelPx = isAtEdge ? edge - el.getBoundingClientRect().right : 0;
      store
        .getState()
        .setViewport(el.clientWidth, el.clientHeight, Math.max(0, Math.round(panelPx)));
    };
    measure();
    measureNow.current = measure;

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
      rest(zoom, isNew) {
        if (isNew) setZoom(zoom);
        else startTransition(() => setZoom(zoom));
        return zoom !== latest.current.zoom;
      },
      moved: (camera) => drawRulerAt.current?.(camera),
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

  // A sheet is as wide as the column, so with one open that can come or go without any change to the
  // size of the map, which the observer above would hear of.
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when the column comes or goes
  useLayoutEffect(() => measureNow.current?.(), [isBesidePanel]);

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

  const names = useMemo(
    () =>
      new Map([
        ...scene.layout.trees.map(({ id, name }) => [id, name] as const),
        ...scene.layout.areas.map(({ id, name }) => [id, name] as const),
        ...spokenWords(scene),
      ]),
    [scene],
  );
  const findAt = useCallback(
    (at: Vec) => {
      const ctx = context();
      const [target] = ctx.hitTest(ctx.toWorld(at));
      const words = target && names.get(target.id);
      return words ? { target, words } : null;
    },
    [context, names],
  );

  const targets = useMemo(() => selectable(scene.layout, mode), [scene.layout, mode]);
  const size = {
    width: viewport.width + overscan(viewport.width, viewport.height) * 2,
    height: viewport.height + overscan(viewport.width, viewport.height) * 2,
  };
  const pad = overscan(viewport.width, viewport.height);
  const overlays = useMemo(
    () =>
      activeTools.map(
        ({ id, WorldOverlay }) =>
          WorldOverlay && <WorldOverlay key={id} scene={scene} zoom={zoom} />,
      ),
    [activeTools, scene, zoom],
  );

  return (
    <div className={`map-root ${className}`}>
      {orderedSources.map((source) => (
        <SourceHost
          key={source.id}
          source={source}
          layout={isThen ? layoutOn(stored, date) : stored}
          date={date}
          onReport={reportLooks}
        />
      ))}
      {activeLayers.map((layer) => (
        <LayerHost key={layer.id} layer={layer} scene={bare} onReport={reportNodes} />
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
              hasGrid={hasGrid}
              hasNames={hasNames || mode === 'edit'}
              selection={selection}
              onPress={onPress}
              onFocus={onFocus}
            >
              {overlays}
            </SceneView>
          </div>
        </div>
      </div>
      {hasGrid && <Ruler store={store} unit={unit} drawAt={drawRulerAt} />}
      {activeTools.map(
        ({ id, ScreenOverlay }) =>
          ScreenOverlay && (
            <div key={id} className="map-overlay">
              <ScreenOverlay scene={scene} />
            </div>
          ),
      )}
      {/* Names are on the plot while it is edited, and a layer or a day says its own words there. */}
      {mode !== 'edit' && <HoverName surface={root} find={findAt} />}
      {children}
    </div>
  );
}

const byOrder = (a: { order: number }, b: { order: number }) => a.order - b.order;

// ── Running plug-ins' hooks ──────────────────────────────────────────────────

/** A scene is only compared by what it is, since it holds everything there is on the map. */
const isSameAdded = (a: Added, b: Added) => a.scene === b.scene && isDeepEqual(a.nodes, b.nodes);

/** Results by id, updated only when they really changed. */
function useReports<T>(
  isSame: (a: T, b: T) => boolean,
  canWait: () => boolean,
): [Readonly<Record<string, T>>, (id: string, value: T | null) => void] {
  const [reports, setReports] = useState<Readonly<Record<string, T>>>({});
  /**
   * With the newest of each. State is set to this and never made from what was there before: while a
   * report that can wait does so, React would make that anew in every render, which is a new picture
   * and new reports, without end.
   */
  const newest = useRef(reports);
  const report = useCallback(
    (id: string, value: T | null) => {
      const { [id]: last, ...others } = newest.current;
      if (value === null ? !last : last && isSame(last, value)) return;
      const all = value === null ? others : ({ ...others, [id]: value } as Record<string, T>);
      newest.current = all;
      if (canWait()) startTransition(() => setReports(all));
      else setReports(all);
    },
    [isSame, canWait],
  );
  return [reports, report];
}

/**
 * The day that is drawn. While somebody pulls through the year it goes after the flag as fast as this
 * phone can draw, from one picture to the newest day, and the finger waits for none of them.
 */
function useFollowing(date: ISODate, isPulled: boolean): ISODate {
  const [drawn, setDrawn] = useState(date);
  const [isDrawing, draw] = useTransition();
  if (!isPulled && drawn !== date) setDrawn(date);
  useEffect(() => {
    if (isPulled && !isDrawing && drawn !== date) draw(() => setDrawn(date));
  }, [isPulled, isDrawing, drawn, date]);
  return isPulled ? drawn : date;
}

/** What is shown until all that belongs to the next picture is there: the last one that was whole. */
function useWhole<T>(next: T, isWhole: boolean): T {
  const [last, setLast] = useState(next);
  if (isWhole && last !== next) setLast(next);
  return isWhole ? next : last;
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
  onReport(id: string, told: Told | null): void;
}) {
  const looks = source.useLooks(layout, date);
  useLayoutEffect(() => onReport(source.id, { date, looks }), [onReport, source.id, date, looks]);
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
  onReport(id: string, added: Added | null): void;
}) {
  const nodes = layer.useNodes(scene);
  useLayoutEffect(() => onReport(layer.id, { scene, nodes }), [onReport, layer.id, scene, nodes]);
  useEffect(() => () => onReport(layer.id, null), [onReport, layer.id]);
  return null;
});
