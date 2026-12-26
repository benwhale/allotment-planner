/** The painted picture: the scene's nodes in order, then what can be focused, then names. */
import {
  type KeyboardEvent,
  memo,
  type ReactNode,
  type Ref,
  useEffect,
  useId,
  useMemo,
  useState,
} from 'react';
import { ArtStyle, TextureDefs } from '../art';
import type { Rect, Shape } from '../domain/types';
import { Grid } from './Grid';
import { canopyOf, shapeOf } from './hit-test';
import { createLabelLayout, type MeasureText, NAME_PX, roughWidth } from './labels';
import { isDetailedAt, LabelView, MarkView, WorldNodeView } from './NodeView';
import { cornersOf, grow, shapePath } from './outline';
import { plotShape, spokenWords } from './scene';
import {
  type Band,
  bands,
  type GridStep,
  type LabelNode,
  type MapLayout,
  type MapState,
  type MapTarget,
  type MapTurn,
  type MarkNode,
  type Scene,
  type SceneNode,
} from './types';
import { toTurned, turnMatrix, turnShape } from './view';

/** Pictures only: `Targets` says the same in words. */
const drawing = { 'aria-hidden': true } as const;

interface SceneViewProps {
  /** The group that carries the camera. */
  ref: Ref<SVGGElement>;
  width: number;
  height: number;
  nodes: readonly SceneNode[];
  /** What can be selected in this mode. */
  layout: MapLayout;
  /** What the nodes were made from, for the words of each thing. */
  scene: Scene;
  zoom: number;
  turn: MapTurn;
  mode: MapState['mode'];
  gridCm: GridStep | null;
  hasNames: boolean;
  selection: MapTarget | null;
  /** A key or a screen reader has pressed something. */
  onPress(target: MapTarget): void;
  /** A keyboard has reached something, which may be off screen. */
  onFocus(target: MapTarget): void;
  /** Tools' own drawings, in world space. */
  children?: ReactNode;
}

export const SceneView = memo(function SceneView(props: SceneViewProps) {
  const { nodes, layout, zoom, turn, selection, hasNames } = props;
  const isEditing = props.mode === 'edit';
  const measure = useTextMeasure();
  const plotClip = useId();
  const matrix = turnMatrix(layout.plot, turn);

  const layoutLabels = useMemo(
    () =>
      createLabelLayout(
        zoom,
        (room) => turnShape(room, layout.plot, turn) as Rect,
        measure,
        hasNames,
      ),
    [zoom, layout.plot, turn, measure, hasNames],
  );
  const labels = useMemo(
    () => layoutLabels(nodes.filter((n): n is LabelNode => n.type === 'label')),
    [layoutLabels, nodes],
  );
  const marks = useMemo(
    () => nodes.filter((n): n is MarkNode => n.type === 'mark' && zoom >= (n.minZoom ?? 0)),
    [nodes, zoom],
  );
  const selected = selection && shapeOf(layout, selection);
  const drawn = (from: readonly Band[]) =>
    from.map((band) => (
      <BandView
        key={band}
        nodes={nodes.filter((n) => n.band === band).filter(isWorldNode)}
        zoom={zoom}
        turn={turn}
        plotClip={plotClip}
      />
    ));

  return (
    <>
      <ArtStyle />
      <svg width={props.width} height={props.height} role="presentation">
        <clipPath id={plotClip}>
          <path d={shapePath(plotShape(layout.plot))} />
        </clipPath>
        {/* The marks of the ground, each tile turned back so that grass still grows up the screen. */}
        <defs>
          <TextureDefs turnDeg={turn} />
        </defs>
        <g ref={props.ref}>
          <g transform={matrix} {...drawing}>
            {drawn(groundBands)}
            {(props.gridCm || isEditing) && (
              <Grid
                plot={layout.plot}
                turn={turn}
                zoom={zoom}
                finestCm={props.gridCm ?? 100}
                isEditing={isEditing}
                clip={plotClip}
              />
            )}
            {drawn(standingBands)}
            {selected && <StringLine shape={selected} zoom={zoom} hasPegs={!isEditing} />}
          </g>
          <g transform={matrix}>
            <Targets {...props} />
          </g>
          <g transform={matrix} {...drawing}>
            {drawn(nameBands)}
          </g>
          <g {...drawing} data-labels-zoom={zoom}>
            {labels.map(({ key, placed }) => (
              <LabelView key={key} placed={placed} zoom={zoom} />
            ))}
            {marks.map((n) => (
              <MarkView key={n.key} node={n} at={toTurned(n.at, layout.plot, turn)} zoom={zoom} />
            ))}
          </g>
          <g transform={matrix} {...drawing}>
            {props.children}
          </g>
        </g>
      </svg>
    </>
  );
});

/** From the edge of what is chosen to the string round it, on screen. */
export const STRING_GAP_PX = 5;

/**
 * What is chosen is marked out as a bed is: a string line, with a peg at each corner. Edit mode has
 * handles of its own where the pegs would be.
 */
function StringLine({ shape, zoom, hasPegs }: { shape: Shape; zoom: number; hasPegs: boolean }) {
  const around = grow(shape, STRING_GAP_PX / zoom);
  const line = shapePath(around);
  // Each is a stroke with square ends that goes nowhere, so it is as large at every zoom. A round
  // thing is marked out from one peg in its middle.
  const pegs = cornersOf(around);
  if (shape.type === 'circle') pegs.push({ x: shape.cx, y: shape.cy });
  const dots = pegs.map((p) => `M${p.x} ${p.y}h0.01`).join('');
  return (
    <g data-testid="map-selection">
      <path className="map-string-casing" d={line} />
      <path className="map-string" d={line} />
      {hasPegs && <path className="map-peg-casing" d={dots} />}
      {hasPegs && <path className="map-peg" d={dots} />}
    </g>
  );
}

type WorldNode = Exclude<SceneNode, LabelNode | MarkNode>;
const isWorldNode = (n: SceneNode): n is WorldNode => n.type !== 'label' && n.type !== 'mark';

/** Lies flat, so the grid is printed over it. */
const groundBands: readonly Band[] = ['ground', 'areas', 'beds'];
/** Drawn over the string line and over tools, as names are. */
const nameBands: readonly Band[] = ['labels', 'badges'];
const standingBands = bands.filter((b) => !groundBands.includes(b) && !nameBands.includes(b));

interface BandViewProps {
  nodes: readonly WorldNode[];
  zoom: number;
  turn: MapTurn;
  plotClip: string;
}

/** Drawn again only when one of its own nodes changed. */
const BandView = memo(
  function BandView({ nodes, zoom, ...rest }: BandViewProps) {
    return nodes.map((n) => (
      <WorldNodeView key={n.key} node={n} isDetailed={isDetailedAt(n, zoom)} {...rest} />
    ));
  },
  (before, after) =>
    before.zoom === after.zoom &&
    before.turn === after.turn &&
    isSameList(before.nodes, after.nodes),
);

const isSameList = (a: readonly unknown[], b: readonly unknown[]) =>
  a.length === b.length && a.every((item, i) => item === b[i]);

// ── What a keyboard or screen reader meets ───────────────────────────────────

function Targets({ layout, scene, nodes, selection, onPress, onFocus }: SceneViewProps) {
  const words = useMemo(() => spokenWords(scene), [scene]);
  const onPlates = useMemo(
    () => new Map(nodes.map((node) => [node.key, node.type === 'label' ? node.spoken : undefined])),
    [nodes],
  );
  const items: Pick<TargetProps, 'kind' | 'id' | 'name' | 'shape'>[] = [
    ...layout.beds.map(({ id, name, shape }) => ({
      kind: 'bed' as const,
      id,
      name: words.get(id) ?? name,
      shape,
    })),
    ...layout.trees.map((tree) => ({
      kind: 'tree' as const,
      id: tree.id,
      name: tree.name,
      shape: canopyOf(tree),
    })),
    ...layout.structures.map(({ id, name, shape }) => ({
      kind: 'structure' as const,
      id,
      name: words.get(id) ?? name,
      shape,
    })),
    ...layout.areas.map(({ id, name, kind, shape }) => ({
      kind: 'area' as const,
      id,
      name: name ?? kind,
      shape,
    })),
  ];
  return items.map((item) => (
    <Target
      key={`${item.kind}:${item.id}`}
      {...item}
      name={joined(item.name, onPlates.get(`${item.kind}:${item.id}:label`))}
      isSelected={selection?.kind === item.kind && selection.id === item.id}
      onPress={onPress}
      onFocus={onFocus}
    />
  ));
}

const joined = (name: string, added: string | undefined) => (added ? `${name}, ${added}` : name);

interface TargetProps extends MapTarget {
  name: string;
  shape: Shape;
  isSelected: boolean;
  onPress(target: MapTarget): void;
  onFocus(target: MapTarget): void;
}

const Target = memo(function Target(props: TargetProps) {
  const { kind, id, name, shape, isSelected, onPress, onFocus } = props;
  const d = shapePath(shape);
  const press = () => onPress({ kind, id });
  return (
    // biome-ignore lint/a11y/useSemanticElements: an SVG shape cannot be a <button>
    <g
      className="map-target"
      role="button"
      tabIndex={0}
      aria-label={name}
      aria-pressed={isSelected}
      data-target={kind}
      // Fingers are handled by the map itself; this is for keys and assistive technology.
      onClick={press}
      onFocus={(e) => e.currentTarget.matches(':focus-visible') && onFocus({ kind, id })}
      onKeyDown={(e: KeyboardEvent) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        e.preventDefault();
        e.stopPropagation();
        press();
      }}
    >
      <path className="map-focus-halo" d={d} />
      <path className="map-focus" d={d} />
    </g>
  );
});

// ── Measuring text ───────────────────────────────────────────────────────────

function canvasMeasure(font: string): MeasureText {
  const context = document.createElement('canvas').getContext?.('2d');
  if (!context) return roughWidth;
  context.font = font;
  const widths = new Map<string, number>();
  return (text) => {
    let width = widths.get(text);
    if (width === undefined) {
      width = context.measureText(text).width;
      widths.set(text, width);
    }
    return width;
  };
}

function measureNow() {
  const font = `700 ${NAME_PX}px ${getComputedStyle(document.body).fontFamily}`;
  return { measure: canvasMeasure(font), isStandIn: document.fonts?.check(font) === false };
}

/** Measures again once the app's font has loaded, if the first pass had to use a stand-in. */
export function useTextMeasure(): MeasureText {
  const [{ measure, isStandIn }, setPass] = useState(measureNow);
  useEffect(() => {
    if (!isStandIn) return;
    let isCurrent = true;
    document.fonts.ready.then(() => {
      if (isCurrent) setPass(measureNow);
    });
    return () => {
      isCurrent = false;
    };
  }, [isStandIn]);
  return measure;
}
