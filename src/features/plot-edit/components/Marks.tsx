/** Drawn over the plot while the layout is edited: handles, and what a dragged thing is in line with. */
import { Lock, RotateCw } from 'lucide-react';
import type { ReactNode } from 'react';
import { useSetting } from '@/db';
import { pivot, rotatePoint, rotationOf, unrotatedBounds, type Vec } from '@/domain/geometry';
import { type MapTurn, type Scene, shapePath, useMapStore } from '@/map';
import { formatLength } from '@/ui/format';
import { useEdits } from '../edits';
import { cursorOf, type Handle, handlesOf, spreadOf } from '../model/handles';
import type { Gap, Line } from '../model/snapping';
import { type Thing, thingOf } from '../thing';

const ink = 'var(--map-selection)';
const plate = 'var(--map-plate)';

export function Marks({ scene, zoom }: { scene: Scene; zoom: number }) {
  const mode = useMapStore((s) => s.mode);
  const selection = useMapStore((s) => s.selection);
  const turn = useMapStore((s) => s.turn);
  const drag = useEdits((s) => s.drag);
  const thing = mode === 'edit' ? thingOf(scene.layout, selection) : null;
  if (!thing) return null;
  if (thing.record.locked) return <LockedMark thing={thing} zoom={zoom} />;
  if (!drag) return <Handles thing={thing} zoom={zoom} turn={turn} />;
  return (
    <g data-testid="edit-guides">
      {drag.lines.map((line) => (
        <GuideLine key={`${line.axis}${line.at}`} line={line} />
      ))}
      {drag.gaps.map((gap) => (
        <GapMark key={`${gap.axis}${gap.from}`} gap={gap} zoom={zoom} turn={turn} />
      ))}
    </g>
  );
}

/** Its content is in pixels, at a point on the plot. */
function Still({
  at,
  zoom,
  deg = 0,
  children,
}: {
  at: Vec;
  zoom: number;
  deg?: number;
  children: ReactNode;
}) {
  return (
    <g transform={`translate(${at.x} ${at.y}) rotate(${deg}) scale(${1 / zoom})`}>{children}</g>
  );
}

// ── Handles ──────────────────────────────────────────────────────────────────

function Handles({ thing, zoom, turn }: { thing: Thing; zoom: number; turn: MapTurn }) {
  const { shape } = thing;
  const deg = rotationOf(shape);
  const spread = spreadOf(shape, zoom);
  return (
    <g data-testid="edit-handles">
      {(spread.x > 1 || spread.y > 1) && <Frame thing={thing} spread={spread} />}
      {handlesOf(shape, { zoom, turn }).map((handle) =>
        handle.type === 'turn' ? (
          <TurnHandle key="turn" handle={handle} zoom={zoom} turn={turn} />
        ) : (
          <Peg key={keyOf(handle)} handle={handle} zoom={zoom} deg={deg} thing={thing} />
        ),
      )}
    </g>
  );
}

type SizeHandle = Exclude<Handle, { type: 'turn' }>;
type TurnHandle = Extract<Handle, { type: 'turn' }>;

const keyOf = (handle: SizeHandle): string => {
  if (handle.type === 'edge') return `edge ${handle.edge}`;
  if (handle.type === 'corner') return `corner ${handle.corner}`;
  return `size ${handle.sides.x} ${handle.sides.y}`;
};

/** A square on a corner, and a bar along a side. */
function Peg({
  handle,
  zoom,
  deg,
  thing,
}: {
  handle: SizeHandle;
  zoom: number;
  deg: number;
  thing: Thing;
}) {
  const along = barAngle(handle, thing);
  const [w, h] = along === null ? [18, 18] : [30, 12];
  return (
    <Still at={handle.at} zoom={zoom} deg={along ?? deg}>
      <rect
        data-handle={keyOf(handle)}
        x={-w / 2}
        y={-h / 2}
        width={w}
        height={h}
        fill={plate}
        stroke={ink}
        strokeWidth={3}
        style={{ cursor: handle.type === 'size' ? cursorOf(handle.sides, deg) : 'move' }}
      />
    </Still>
  );
}

/** The angle of the side that a handle stands in the middle of; null for a corner. */
function barAngle(handle: SizeHandle, { shape }: Thing): number | null {
  if (handle.type === 'corner') return null;
  if (handle.type === 'edge') {
    if (shape.type !== 'polygon') return null;
    const [a, b] = [handle.edge, handle.edge + 1].map(
      (i) => shape.points[i % shape.points.length] as [number, number],
    ) as [[number, number], [number, number]];
    return (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI + rotationOf(shape);
  }
  const { x, y } = handle.sides;
  if (x !== 0 && y !== 0) return null;
  return rotationOf(shape) + (x === 0 ? 0 : 90);
}

function TurnHandle({ handle, zoom, turn }: { handle: TurnHandle; zoom: number; turn: MapTurn }) {
  const { from, at } = handle;
  return (
    <>
      <Cased d={`M${from.x} ${from.y}L${at.x} ${at.y}`} />
      <Still at={at} zoom={zoom} deg={-turn}>
        <rect
          data-handle="turn"
          x={-17}
          y={-17}
          width={34}
          height={34}
          fill={plate}
          stroke={ink}
          strokeWidth={3}
          style={{ cursor: 'grab' }}
        />
        <RotateCw x={-11} y={-11} width={22} height={22} color={ink} strokeWidth={2.75} />
      </Still>
    </>
  );
}

/** Joins the handles of something small, which stand further out than its corners. */
function Frame({ thing, spread }: { thing: Thing; spread: Vec }) {
  const { shape } = thing;
  const middle = pivot(shape);
  const { w, h } = unrotatedBounds(shape);
  const half = { x: (w / 2) * spread.x, y: (h / 2) * spread.y };
  const corners = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([x = 0, y = 0]) =>
    rotatePoint({ x: middle.x + x * half.x, y: middle.y + y * half.y }, middle, rotationOf(shape)),
  );
  const d = shapePath({ type: 'polygon', points: corners.map((p) => [p.x, p.y]) });
  return <Cased d={d} dashPx={[4, 5]} />;
}

function LockedMark({ thing, zoom }: { thing: Thing; zoom: number }) {
  const turn = useMapStore((s) => s.turn);
  return (
    <Still at={pivot(thing.shape)} zoom={zoom} deg={-turn}>
      <rect x={-17} y={-17} width={34} height={34} fill={plate} stroke={ink} strokeWidth={3} />
      <Lock x={-11} y={-11} width={22} height={22} color={ink} strokeWidth={2.75} />
    </Still>
  );
}

// ── In line ──────────────────────────────────────────────────────────────────

/** A line in ink that shows on every ground, because it lies on a wider one in the plate colour. */
function Cased({ d, dashPx }: { d: string; dashPx?: readonly number[] }) {
  return (
    <>
      <path d={d} fill="none" stroke={plate} strokeWidth={5} vectorEffect="non-scaling-stroke" />
      <path
        d={d}
        fill="none"
        stroke={ink}
        strokeWidth={2}
        strokeDasharray={dashPx?.join(' ')}
        vectorEffect="non-scaling-stroke"
      />
    </>
  );
}

function GuideLine({ line: { axis, at, from, to } }: { line: Line }) {
  const d = axis === 'x' ? `M${at} ${from}V${to}` : `M${from} ${at}H${to}`;
  return <Cased d={d} dashPx={[8, 4]} />;
}

const TICK_PX = 7;

/** One of several equal gaps: its length, between two ticks. */
function GapMark({ gap, zoom, turn }: { gap: Gap; zoom: number; turn: MapTurn }) {
  const unit = useSetting('lengthUnit') ?? 'm';
  const { axis, from, to, at } = gap;
  const tick = TICK_PX / zoom;
  const d =
    axis === 'x'
      ? `M${from} ${at}H${to}M${from} ${at - tick}v${tick * 2}M${to} ${at - tick}v${tick * 2}`
      : `M${at} ${from}V${to}M${at - tick} ${from}h${tick * 2}M${at - tick} ${to}h${tick * 2}`;
  const middle = (from + to) / 2;
  const text = formatLength(to - from, unit);
  const width = text.length * 8 + 12;
  return (
    <>
      <Cased d={d} />
      <Still
        at={axis === 'x' ? { x: middle, y: at } : { x: at, y: middle }}
        zoom={zoom}
        deg={-turn}
      >
        <rect x={-width / 2} y={-11} width={width} height={22} fill={ink} />
        <text
          textAnchor="middle"
          dominantBaseline="central"
          fontSize={14}
          fontWeight={700}
          fill={plate}
        >
          {text}
        </text>
      </Still>
    </>
  );
}
