/**
 * A still picture of the plot, or of a part of it, with what grows there. It is for a page that
 * scrolls, where a map of its own would take every touch. What it shows has to be said beside it.
 */
import { type MouseEvent, useId, useMemo } from 'react';
import { ArtStyle, TextureDefs } from '../art';
import type { Bounds, Vec } from '../domain/geometry';
import type { ISODate, Rect } from '../domain/types';
import type { SeenAs } from './bed-marks';
import { createLabelLayout } from './labels';
import { isDetailedAt, LabelView, MarkView, WorldNodeView } from './NodeView';
import { shapePath } from './outline';
import { useTextMeasure } from './SceneView';
import { buildScene, plotShape, withExtraNodes } from './scene';
import type { LabelNode, MapLayout, MapTurn, MarkNode, PlantLook, Scene, SceneNode } from './types';
import { fromTurned, toTurned, turnedBox, turnMatrix, turnShape } from './view';
import './map.css';

export interface PlotPictureProps {
  layout: MapLayout;
  /** The part of the plot to show, in world centimetres. Absent = all of it. */
  within?: Bounds | undefined;
  /** The width in pixels. The height follows from what is shown. */
  widthPx: number;
  date: ISODate;
  turn?: MapTurn;
  plants?: readonly PlantLook[];
  /** What to draw as well, or in place of a node with the same key. Keep it stable. */
  addNodes?: (scene: Scene, view: Required<SeenAs>) => readonly SceneNode[];
  /** Somebody has tapped a place, in world centimetres. */
  onTap?: (at: Vec) => void;
}

const none: readonly never[] = [];

type WorldNode = Exclude<SceneNode, LabelNode | MarkNode>;
const isInWorld = (node: SceneNode): node is WorldNode =>
  node.type !== 'label' && node.type !== 'mark';

export function PlotPicture({
  layout,
  within,
  widthPx,
  date,
  turn = 0,
  plants = none,
  addNodes,
  onTap,
}: PlotPictureProps) {
  const plotClip = useId();
  const measure = useTextMeasure();
  const { plot } = layout;
  const box = turnedBox(plot, turn, within);
  const zoom = widthPx / box.w;
  const scene = useMemo(() => buildScene({ layout, plants, date }), [layout, plants, date]);
  const nodes = useMemo(
    () => withExtraNodes(scene.nodes, addNodes?.(scene, { zoom, turn, measure }) ?? none),
    [scene, addNodes, zoom, turn, measure],
  );
  const labels = useMemo(() => {
    const place = createLabelLayout(zoom, (room) => turnShape(room, plot, turn) as Rect, measure);
    return place(nodes.filter((node) => node.type === 'label'));
  }, [nodes, zoom, turn, measure, plot]);

  const dashed = useMemo(
    () => new Set(nodes.flatMap((n) => (n.type === 'label' && n.isDashed ? [n.key] : []))),
    [nodes],
  );

  const tap = ({ clientX, clientY, currentTarget }: MouseEvent) => {
    const { left, top } = currentTarget.getBoundingClientRect();
    const at = { x: box.x + (clientX - left) / zoom, y: box.y + (clientY - top) / zoom };
    onTap?.(fromTurned(at, plot, turn));
  };
  return (
    <>
      <ArtStyle />
      <svg
        aria-hidden
        width={widthPx}
        height={box.h * zoom}
        viewBox={[box.x, box.y, box.w, box.h].join(' ')}
        onClick={onTap && tap}
      >
        <clipPath id={plotClip}>
          <path d={shapePath(plotShape(plot))} />
        </clipPath>
        <defs>
          <TextureDefs turnDeg={turn} />
        </defs>
        <g transform={turnMatrix(plot, turn)}>
          {nodes.filter(isInWorld).map((node) => (
            <WorldNodeView
              key={node.key}
              node={node}
              isDetailed={isDetailedAt(node, zoom)}
              turn={turn}
              plotClip={plotClip}
            />
          ))}
        </g>
        {labels.map(({ key, placed }) => (
          <LabelView key={key} placed={placed} zoom={zoom} isDashed={dashed.has(key)} />
        ))}
        {nodes.map((node) =>
          node.type === 'mark' && zoom >= (node.minZoom ?? 0) ? (
            <MarkView key={node.key} node={node} at={toTurned(node.at, plot, turn)} zoom={zoom} />
          ) : null,
        )}
      </svg>
    </>
  );
}
