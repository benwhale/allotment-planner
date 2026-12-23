/** Draws scene nodes as SVG. Each one is memoised, so only nodes that changed are drawn again. */
import { memo } from 'react';
import type { Vec } from '../domain/geometry';
import type { PlacedLabel } from './labels';
import { shapePath } from './scene';
import type { CustomNode, MarkNode, PathNode, PlantsNode, ShapeNode } from './types';

/** A plant is drawn on its own from this width on screen; below it the crop is a tint. */
export const PLANT_MIN_PX = 12;

type WorldNode = ShapeNode | PathNode | PlantsNode | CustomNode;

/** The zoom a node must be redrawn for, so that nodes in plain centimetres ignore zooming. */
export function zoomKey(node: WorldNode, zoom: number): number {
  switch (node.type) {
    case 'shape':
    case 'path':
      return node.strokePx !== undefined || node.dashPx !== undefined ? zoom : 1;
    case 'plants':
      return node.look.plantCm * zoom >= PLANT_MIN_PX ? 1 : 0;
    case 'custom':
      return 1;
  }
}

export const WorldNodeView = memo(function WorldNodeView({
  node,
  zoom,
}: {
  node: WorldNode;
  /** From `zoomKey`. */
  zoom: number;
}) {
  switch (node.type) {
    case 'custom':
      return <g className={node.className}>{node.content}</g>;
    case 'plants':
      return <Plants node={node} isDetailed={zoom === 1} />;
    case 'shape':
    case 'path': {
      const strokeWidth = node.strokePx !== undefined ? node.strokePx / zoom : node.strokeCm;
      // `opacity` makes the browser composite the shape on its own, so it is kept for shapes whose
      // stroke would otherwise show through their fill.
      const opacity =
        node.stroke === undefined ? { fillOpacity: node.opacity } : { opacity: node.opacity };
      return (
        <path
          className={node.className}
          d={node.type === 'path' ? node.d : shapePath(node.shape, node.cornerCm)}
          fill={node.fill ?? 'none'}
          stroke={node.stroke}
          strokeWidth={strokeWidth}
          strokeLinejoin="round"
          strokeLinecap="round"
          strokeDasharray={node.dashPx?.map((d) => d / zoom).join(' ')}
          {...opacity}
          transform={
            node.type === 'shape' && node.offset
              ? `translate(${node.offset.x} ${node.offset.y})`
              : undefined
          }
        />
      );
    }
  }
});

function Plants({ node, isDetailed }: { node: PlantsNode; isDetailed: boolean }) {
  const { look, items, ground } = node;
  if (!isDetailed) {
    return (
      <path
        d={shapePath(ground, 8)}
        fill={look.colour}
        fillOpacity={look.planned ? 0.3 : 0.6}
        data-plants="swatch"
      />
    );
  }
  return (
    <g opacity={look.planned ? 0.5 : undefined} data-plants="detailed" fill={look.colour}>
      {items.map((p) => (
        <circle key={`${p.x} ${p.y}`} cx={p.x} cy={p.y} r={p.sizeCm / 2} />
      ))}
    </g>
  );
}

/** Text at a fixed size on screen. `at` is in the space of the enclosing group. */
export const LabelView = memo(function LabelView({
  placed,
  zoom,
}: {
  placed: PlacedLabel;
  zoom: number;
}) {
  return (
    <g
      className="map-label"
      transform={`translate(${placed.at.x} ${placed.at.y}) rotate(${placed.turnDeg}) scale(${1 / zoom})`}
    >
      {placed.lines.map((line) => (
        <text key={line.dy} y={line.dy} fontSize={line.px} fontWeight={line.weight}>
          {line.text}
        </text>
      ))}
    </g>
  );
});

export const MarkView = memo(function MarkView({
  node,
  at,
  zoom,
}: {
  node: MarkNode;
  at: Vec;
  zoom: number;
}) {
  return (
    <g className={node.className} transform={`translate(${at.x} ${at.y}) scale(${1 / zoom})`}>
      {node.content}
    </g>
  );
});
