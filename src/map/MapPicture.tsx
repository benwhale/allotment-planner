/** A few things as the map draws them, without their names: for a list of what can be put there. */
import { useId, useMemo } from 'react';
import { ArtStyle } from '../art';
import type { ISODate } from '../domain/types';
import { WorldNodeView } from './NodeView';
import { buildScene } from './scene';
import type { MapLayout, MapTurn, SceneNode } from './types';
import { turnMatrix } from './view';

/** What grows is left out: a bed in a list is a bed, and neither empty nor full. */
const isPictured = (node: SceneNode): node is Exclude<SceneNode, { type: 'label' | 'mark' }> =>
  node.type !== 'label' && node.type !== 'mark' && node.band !== 'plants';

export function MapPicture({
  layout,
  size,
  date,
  turn = 0,
}: {
  /** Its plot is the ground of the picture, so make it just large enough. */
  layout: MapLayout;
  /** The width in pixels. A plot that is not square is as much higher or lower. */
  size: number;
  /** Trees and hedges look the way they do on this day. */
  date: ISODate;
  turn?: MapTurn;
}) {
  const plotClip = useId();
  const nodes = useMemo(
    () => buildScene({ layout, date }).nodes.filter(isPictured),
    [layout, date],
  );
  const { widthCm, heightCm } = layout.plot;
  const [w, h] = turn === 90 || turn === 270 ? [heightCm, widthCm] : [widthCm, heightCm];
  return (
    <>
      <ArtStyle />
      <svg aria-hidden width={size} height={(size * h) / w} viewBox={`0 0 ${w} ${h}`}>
        <clipPath id={plotClip}>
          <path d={`M0 0H${widthCm}V${heightCm}H0Z`} />
        </clipPath>
        <g transform={turnMatrix(layout.plot, turn)}>
          {nodes.map((node) => (
            <WorldNodeView key={node.key} node={node} isDetailed turn={turn} plotClip={plotClip} />
          ))}
        </g>
      </svg>
    </>
  );
}
