/** Two things that the map always shows: what nobody has checked yet, and a grid while editing. */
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

const METRE_CM = 100;

/** Lines one metre apart, counted from the left and the top as they are seen. */
export function gridPath(plot: { w: number; h: number }, turn: MapTurn): string {
  const lines = (length: number, isFromEnd: boolean) =>
    Array.from({ length: Math.ceil(length / METRE_CM) - 1 }, (_, i) => {
      const from = (i + 1) * METRE_CM;
      return isFromEnd ? length - from : from;
    });
  const across = lines(plot.w, turn === 180 || turn === 270);
  const down = lines(plot.h, turn === 90 || turn === 180);
  return [...across.map((x) => `M${x} 0V${plot.h}`), ...down.map((y) => `M0 ${y}H${plot.w}`)].join(
    '',
  );
}

export const metreGrid: MapLayer = {
  id: 'metre-grid',
  order: 10,
  label: 'Metre grid',
  kind: 'always',
  useNodes({ layout: { plot } }) {
    const turn = useMapStore((s) => s.turn);
    const isEditing = useMapStore((s) => s.mode === 'edit');
    const { widthCm: w, heightCm: h } = plot;
    return useMemo(
      () =>
        isEditing
          ? [
              {
                key: 'metre-grid',
                band: 'areas',
                type: 'path',
                d: gridPath({ w, h }, turn),
                stroke: 'var(--map-key)',
                strokePx: 1,
                opacity: 0.35,
              },
            ]
          : [],
      [isEditing, turn, w, h],
    );
  },
};
