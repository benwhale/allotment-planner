/** The painted picture: the scene's nodes in order, then what can be focused, then text. */
import {
  type KeyboardEvent,
  memo,
  type ReactNode,
  type Ref,
  useEffect,
  useMemo,
  useState,
} from 'react';
import type { Rect, Shape } from '../domain/types';
import { canopyOf, shapeOf } from './hit-test';
import { createLabelLayout, type MeasureText, roughWidth } from './labels';
import { LabelView, MarkView, WorldNodeView, zoomKey } from './NodeView';
import { shapePath } from './scene';
import {
  type Band,
  type BedLook,
  bands,
  type LabelNode,
  type MapLayout,
  type MapTarget,
  type MapTurn,
  type MarkNode,
  type SceneNode,
} from './types';
import { toTurned, turnMatrix, turnShape } from './view';

const FAR_CM = 100_000;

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
  bedLooks: Readonly<Record<string, BedLook>>;
  zoom: number;
  turn: MapTurn;
  isFaded: boolean;
  selection: MapTarget | null;
  onSelect(target: MapTarget): void;
  /** A keyboard has reached something, which may be off screen. */
  onFocus(target: MapTarget): void;
  /** Tools' own drawings, in world space. */
  children?: ReactNode;
}

export function SceneView(props: SceneViewProps) {
  const { nodes, layout, zoom, turn, selection } = props;
  const measure = useTextMeasure();
  const matrix = turnMatrix(layout.plot, turn);

  const layoutLabels = useMemo(
    () => createLabelLayout(zoom, (room) => turnShape(room, layout.plot, turn) as Rect, measure),
    [zoom, layout.plot, turn, measure],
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
  const nodesIn = (band: Band) => nodes.filter((n) => n.band === band).filter(isWorldNode);

  return (
    <svg width={props.width} height={props.height} role="presentation">
      <g ref={props.ref}>
        <g transform={matrix} {...drawing}>
          {plotBands.map((band) => (
            <BandView key={band} nodes={nodesIn(band)} zoom={zoom} />
          ))}
        </g>
        {props.isFaded && (
          // Far past every edge, because the same colour on the page around the plot does not show.
          <rect
            x={-FAR_CM}
            y={-FAR_CM}
            width={FAR_CM * 2}
            height={FAR_CM * 2}
            fill="var(--parchment)"
            opacity={0.55}
            {...drawing}
          />
        )}
        <g transform={matrix} {...drawing}>
          {dataBands.map((band) => (
            <BandView key={band} nodes={nodesIn(band)} zoom={zoom} />
          ))}
          {selected && (
            <g fill="none" strokeLinejoin="round" data-testid="map-selection">
              <path
                d={shapePath(selected, 10)}
                stroke="var(--map-label-halo)"
                strokeWidth={6 / zoom}
              />
              <path
                d={shapePath(selected, 10)}
                stroke="var(--map-selection)"
                strokeWidth={3 / zoom}
              />
            </g>
          )}
        </g>
        <g transform={matrix}>
          <Targets {...props} />
          <g {...drawing}>{props.children}</g>
        </g>
        <g {...drawing}>
          {labels.map(({ key, placed }) => (
            <LabelView key={key} placed={placed} zoom={zoom} />
          ))}
          {marks.map((n) => (
            <MarkView key={n.key} node={n} at={toTurned(n.at, layout.plot, turn)} zoom={zoom} />
          ))}
        </g>
      </g>
    </svg>
  );
}

type WorldNode = Exclude<SceneNode, LabelNode | MarkNode>;
const isWorldNode = (n: SceneNode): n is WorldNode => n.type !== 'label' && n.type !== 'mark';

const dataBands: readonly Band[] = ['zones', 'overlay'];
const plotBands = bands.filter((b) => !dataBands.includes(b));

interface BandViewProps {
  nodes: readonly WorldNode[];
  zoom: number;
}

/** Drawn again only when one of its own nodes changed. */
const BandView = memo(
  function BandView({ nodes, zoom }: BandViewProps) {
    return nodes.map((n) => <WorldNodeView key={n.key} node={n} zoom={zoomKey(n, zoom)} />);
  },
  (before, after) => before.zoom === after.zoom && isSameList(before.nodes, after.nodes),
);

const isSameList = (a: readonly unknown[], b: readonly unknown[]) =>
  a.length === b.length && a.every((item, i) => item === b[i]);

// ── What a keyboard or screen reader meets ───────────────────────────────────

function Targets({ layout, bedLooks, selection, zoom, onSelect, onFocus }: SceneViewProps) {
  const items: Pick<TargetProps, 'kind' | 'id' | 'name' | 'shape'>[] = [
    ...layout.beds.map(({ id, name, shape }) => ({
      kind: 'bed' as const,
      id,
      name: [name, ...(bedLooks[id]?.spoken ?? [])].join(', '),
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
      name,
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
      isSelected={selection?.kind === item.kind && selection.id === item.id}
      zoom={zoom}
      onSelect={onSelect}
      onFocus={onFocus}
    />
  ));
}

interface TargetProps extends MapTarget {
  name: string;
  shape: Shape;
  isSelected: boolean;
  zoom: number;
  onSelect(target: MapTarget): void;
  onFocus(target: MapTarget): void;
}

const Target = memo(function Target(props: TargetProps) {
  const { kind, id, name, shape, isSelected, zoom, onSelect, onFocus } = props;
  const d = shapePath(shape, kind === 'bed' ? 10 : 0);
  const select = () => onSelect({ kind, id });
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
      onClick={select}
      onFocus={(e) => e.currentTarget.matches(':focus-visible') && onFocus({ kind, id })}
      onKeyDown={(e: KeyboardEvent) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        e.preventDefault();
        e.stopPropagation();
        select();
      }}
    >
      <path className="map-focus-halo" d={d} strokeWidth={8 / zoom} />
      <path className="map-focus" d={d} strokeWidth={4 / zoom} />
    </g>
  );
});

// ── Measuring text ───────────────────────────────────────────────────────────

function canvasMeasure(): MeasureText {
  const context = document.createElement('canvas').getContext?.('2d');
  if (!context) return roughWidth;
  const { fontFamily } = getComputedStyle(document.body);
  const widths = new Map<string, number>();
  return (text, px, weight) => {
    const key = `${weight} ${text}`;
    let at100 = widths.get(key);
    if (at100 === undefined) {
      context.font = `${weight} 100px ${fontFamily}`;
      at100 = context.measureText(text).width;
      widths.set(key, at100);
    }
    return (at100 * px) / 100;
  };
}

/** Measures again once the app's font has loaded, because the first pass may use a stand-in. */
function useTextMeasure(): MeasureText {
  const [measure, setMeasure] = useState<MeasureText>(canvasMeasure);
  useEffect(() => {
    let isCurrent = true;
    document.fonts?.ready.then(() => {
      if (isCurrent) setMeasure(canvasMeasure);
    });
    return () => {
      isCurrent = false;
    };
  }, []);
  return measure;
}
