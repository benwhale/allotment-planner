/** The painted picture: the scene's nodes in order, then what can be focused, then text. */
import { type KeyboardEvent, type ReactNode, type Ref, useEffect, useMemo, useState } from 'react';
import type { Rect } from '../domain/types';
import { canopyOf, shapeOf } from './hit-test';
import { layoutLabels, type MeasureText, roughWidth } from './labels';
import { LabelView, MarkView, WorldNodeView, zoomKey } from './NodeView';
import { shapePath } from './scene';
import type {
  BedLook,
  LabelNode,
  MapLayout,
  MapTarget,
  MapTurn,
  MarkNode,
  SceneNode,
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

  const plot = useMemo(
    () => nodes.filter((n) => n.band !== 'zones' && n.band !== 'overlay' && isWorldNode(n)),
    [nodes],
  );
  const data = useMemo(
    () => nodes.filter((n) => (n.band === 'zones' || n.band === 'overlay') && isWorldNode(n)),
    [nodes],
  );
  const labels = useMemo(
    () =>
      layoutLabels(
        nodes.filter((n): n is LabelNode => n.type === 'label'),
        zoom,
        (room) => turnShape(room, layout.plot, turn) as Rect,
        measure,
      ),
    [nodes, zoom, layout.plot, turn, measure],
  );
  const marks = useMemo(
    () => nodes.filter((n): n is MarkNode => n.type === 'mark' && zoom >= (n.minZoom ?? 0)),
    [nodes, zoom],
  );
  const selected = selection && shapeOf(layout, selection);

  return (
    <svg width={props.width} height={props.height} role="presentation">
      <g ref={props.ref}>
        <g transform={matrix} {...drawing}>
          {plot.map(
            (n) => isWorldNode(n) && <WorldNodeView key={n.key} node={n} zoom={zoomKey(n, zoom)} />,
          )}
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
          {data.map(
            (n) => isWorldNode(n) && <WorldNodeView key={n.key} node={n} zoom={zoomKey(n, zoom)} />,
          )}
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

// ── What a keyboard or screen reader meets ───────────────────────────────────

function Targets({ layout, bedLooks, selection, zoom, onSelect, onFocus }: SceneViewProps) {
  const items: { target: MapTarget; name: string; d: string }[] = [
    ...layout.beds.map((bed) => ({
      target: { kind: 'bed' as const, id: bed.id },
      name: [bed.name, ...(bedLooks[bed.id]?.spoken ?? [])].join(', '),
      d: shapePath(bed.shape, 10),
    })),
    ...layout.trees.map((tree) => ({
      target: { kind: 'tree' as const, id: tree.id },
      name: tree.name,
      d: shapePath(canopyOf(tree)),
    })),
    ...layout.structures.map((s) => ({
      target: { kind: 'structure' as const, id: s.id },
      name: s.name,
      d: shapePath(s.shape),
    })),
    ...layout.areas.map((area) => ({
      target: { kind: 'area' as const, id: area.id },
      name: area.name ?? area.kind,
      d: shapePath(area.shape),
    })),
  ];
  return items.map(({ target, name, d }) => {
    const select = () => onSelect(target);
    return (
      // biome-ignore lint/a11y/useSemanticElements: an SVG shape cannot be a <button>
      <g
        key={`${target.kind}:${target.id}`}
        className="map-target"
        role="button"
        tabIndex={0}
        aria-label={name}
        aria-pressed={selection?.kind === target.kind && selection.id === target.id}
        data-target={target.kind}
        // Fingers are handled by the map itself; this is for keys and assistive technology.
        onClick={select}
        onFocus={(e) => e.currentTarget.matches(':focus-visible') && onFocus(target)}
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
}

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
