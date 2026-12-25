/** Drawn over the plot while the layout is edited: handles, and what a dragged thing is in line with. */
import { Lock, RotateCw } from 'lucide-react';
import { Fragment, type ReactNode } from 'react';
import { useSetting } from '@/db';
import { pivot, rotatePoint, rotationOf, unrotatedBounds, type Vec } from '@/domain/geometry';
import type { Polygon, Shape } from '@/domain/types';
import { type MapTurn, type Scene, STRING_GAP_PX, shapePath, useMapStore } from '@/map';
import { formatLength } from '@/ui/format';
import { useEdits } from '../edits';
import { cursorOf, edgesOf, HANDLE_PX, type Handle, handlesOf, spreadOf } from '../model/handles';
import { letterOf } from '../model/sides';
import type { Gap, Line } from '../model/snapping';
import { type Thing, thingOf } from '../thing';

const ink = 'var(--map-selection)';
const plate = 'var(--map-plate)';

export function Marks({ scene, zoom }: { scene: Scene; zoom: number }) {
  const mode = useMapStore((s) => s.mode);
  const selection = useMapStore((s) => s.selection);
  const turn = useMapStore((s) => s.turn);
  const drag = useEdits((s) => s.drag);
  const copying = useEdits((s) => s.copying);
  const thing = mode === 'edit' ? thingOf(scene.layout, selection) : null;
  if (!thing) return null;
  if (copying) return <Copies shapes={copying.shapes} />;
  if (thing.record.locked) return <LockedMark thing={thing} zoom={zoom} />;
  if (!drag) return <Handles thing={thing} zoom={zoom} turn={turn} />;
  const isPart = drag.grip.type === 'corner' || drag.grip.type === 'edge';
  return (
    <g data-testid="edit-guides">
      {isPart && thing.shape.type === 'polygon' && (
        <Letters shape={thing.shape} zoom={zoom} turn={turn} />
      )}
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
  return (
    <g data-testid="edit-handles">
      <Frame thing={thing} zoom={zoom} />
      {handlesOf(shape, { zoom, turn }).map((handle) =>
        handle.type === 'turn' ? (
          <TurnHandle key="turn" handle={handle} zoom={zoom} turn={turn} />
        ) : (
          <Peg key={keyOf(handle)} handle={handle} zoom={zoom} deg={deg} thing={thing} />
        ),
      )}
      {shape.type === 'polygon' && <Letters shape={shape} zoom={zoom} turn={turn} />}
    </g>
  );
}

/** Room for a letter between the handles on the corners of a side. */
const LETTERED_PX = 40;
const LETTER_PX = 22;

/** The letter of every side, by which its length is found in the sheet. */
function Letters({ shape, zoom, turn }: { shape: Polygon; zoom: number; turn: MapTurn }) {
  return edgesOf(shape, zoom)
    .filter(({ px }) => px >= LETTERED_PX)
    .map(({ edge, at }) => (
      <Still key={edge} at={at} zoom={zoom} deg={-turn}>
        <rect
          x={-LETTER_PX / 2}
          y={-LETTER_PX / 2}
          width={LETTER_PX}
          height={LETTER_PX}
          fill={ink}
          stroke={plate}
          strokeWidth={2}
          pointerEvents="none"
        />
        <text
          textAnchor="middle"
          dominantBaseline="central"
          fontSize={14}
          fontWeight={700}
          fill={plate}
          pointerEvents="none"
        >
          {letterOf(edge)}
        </text>
      </Still>
    ));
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
  const corner = useEdits((s) => s.corner);
  const isChosen = handle.type === 'corner' && handle.corner === corner;
  const along = barAngle(handle, thing);
  // Long enough to be taken hold of on both sides of its letter.
  const [w, h] = along === null ? [18, 18] : [handle.type === 'edge' ? 54 : 30, 12];
  return (
    <Still at={handle.at} zoom={zoom} deg={along ?? deg}>
      <rect
        data-handle={keyOf(handle)}
        x={-w / 2}
        y={-h / 2}
        width={w}
        height={h}
        fill={isChosen ? ink : plate}
        stroke={isChosen ? plate : ink}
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
          x={-HANDLE_PX / 2}
          y={-HANDLE_PX / 2}
          width={HANDLE_PX}
          height={HANDLE_PX}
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

/** Closer than this to the shape itself, handles need nothing that joins them to it. */
const FRAME_FROM_PX = 4;

/**
 * Joins the handles of something small, which stand further out than its corners. Along the sides
 * where they do not, it runs over the string line that the map draws round what is chosen.
 */
function Frame({ thing: { shape }, zoom }: { thing: Thing; zoom: number }) {
  const spread = spreadOf(shape, zoom);
  const { w, h } = unrotatedBounds(shape);
  const isApart = (length: number, times: number) =>
    (length / 2) * (times - 1) * zoom > FRAME_FROM_PX;
  if (!isApart(w, spread.x) && !isApart(h, spread.y)) return null;

  const middle = pivot(shape);
  const reach = (length: number, times: number) =>
    times > 1 ? times : 1 + STRING_GAP_PX / zoom / (length / 2);
  const by = { x: reach(w, spread.x), y: reach(h, spread.y) };
  const out = ([x, y]: readonly [number, number]): [number, number] => {
    const at = { x: middle.x + (x - middle.x) * by.x, y: middle.y + (y - middle.y) * by.y };
    const { x: turnedX, y: turnedY } = rotatePoint(at, middle, rotationOf(shape));
    return [turnedX, turnedY];
  };
  const { x, y } = unrotatedBounds(shape);
  const box = [
    [x, y],
    [x + w, y],
    [x + w, y + h],
    [x, y + h],
  ] as const;
  const d = shapePath(
    shape.type === 'circle'
      ? { ...shape, r: shape.r * by.x }
      : { type: 'polygon', points: (shape.type === 'polygon' ? shape.points : box).map(out) },
  );
  return (
    <>
      <path className="map-string-casing" d={d} />
      <path className="map-string" d={d} />
    </>
  );
}

function LockedMark({ thing, zoom }: { thing: Thing; zoom: number }) {
  const turn = useMapStore((s) => s.turn);
  return (
    <Still at={pivot(thing.shape)} zoom={zoom} deg={-turn}>
      <rect
        x={-HANDLE_PX / 2}
        y={-HANDLE_PX / 2}
        width={HANDLE_PX}
        height={HANDLE_PX}
        fill={plate}
        stroke={ink}
        strokeWidth={3}
      />
      <Lock x={-11} y={-11} width={22} height={22} color={ink} strokeWidth={2.75} />
    </Still>
  );
}

// ── Copies ───────────────────────────────────────────────────────────────────

/** Where the copies will be: dashed, because they are not there yet. */
function Copies({ shapes }: { shapes: readonly Shape[] }) {
  return (
    <g data-testid="edit-copies">
      {shapes.map((shape) => {
        const d = shapePath(shape);
        return (
          <Fragment key={d}>
            <path d={d} fill={plate} fillOpacity={0.6} />
            <path className="map-string-casing" d={d} />
            <path className="map-string" d={d} />
          </Fragment>
        );
      })}
    </g>
  );
}

// ── In line ──────────────────────────────────────────────────────────────────

/** A line in ink that shows on every ground, because it lies on a wider one in the plate colour. */
function Cased({ d }: { d: string }) {
  return (
    <>
      <path d={d} fill="none" stroke={plate} strokeWidth={5} vectorEffect="non-scaling-stroke" />
      <path d={d} fill="none" stroke={ink} strokeWidth={2} vectorEffect="non-scaling-stroke" />
    </>
  );
}

function GuideLine({ line: { axis, at, from, to } }: { line: Line }) {
  const d = axis === 'x' ? `M${at} ${from}V${to}` : `M${from} ${at}H${to}`;
  return <Cased d={d} />;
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
