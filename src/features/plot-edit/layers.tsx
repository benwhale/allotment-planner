/** What nobody has checked yet is marked on the map. */
import { useMemo } from 'react';
import { outline } from '@/domain/geometry';
import type { Shape } from '@/domain/types';
import { type MapLayer, type MapTurn, type SceneNode, useMapStore } from '@/map';
import { toSeen } from './model/shape';
import { toolId } from './tool';

/** The corner that is seen at the bottom right. Names and water stamps stand at the top left. */
function lowerRight(shape: Shape, turn: MapTurn) {
  const reach = (p: { x: number; y: number }) => {
    const seen = toSeen(p, turn);
    return seen.x + seen.y;
  };
  return outline(shape).reduce((best, p) => (reach(p) > reach(best) ? p : best));
}

const question = (
  <>
    <rect x={-10} y={-10} width={20} height={20} fill="var(--map-plate)" />
    <rect
      x={-8}
      y={-8}
      width={16}
      height={16}
      fill="var(--caution)"
      stroke="var(--on-caution)"
      strokeWidth={1.5}
    />
    <text
      textAnchor="middle"
      dominantBaseline="central"
      fontSize={14}
      fontWeight={700}
      fill="var(--on-caution)"
    >
      ?
    </text>
  </>
);

export const checkMe: MapLayer = {
  id: 'check-me',
  order: 90,
  label: 'Check me',
  kind: 'always',
  useNodes({ layout }) {
    const turn = useMapStore((s) => s.turn);
    // Whoever is at work with another tool cannot check anything just now.
    const isBusy = useMapStore((s) => s.toolId !== null && s.toolId !== toolId);
    return useMemo(() => {
      if (isBusy) return [];
      const { areas, beds, structures, trees } = layout;
      const shapes = [
        ...[...areas, ...beds, ...structures].filter((row) => row.needsConfirm),
        ...trees
          .filter((tree) => tree.needsConfirm)
          .map(({ id, x, y, canopyRadiusCm: r }) => ({
            id,
            shape: { type: 'circle' as const, cx: x, cy: y, r },
          })),
      ];
      return shapes.map(
        ({ id, shape }): SceneNode => ({
          key: `check-me:${id}`,
          band: 'badges',
          type: 'mark',
          at: lowerRight(shape, turn),
          content: question,
        }),
      );
    }, [layout, turn, isBusy]);
  },
};
