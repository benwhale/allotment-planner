import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, RotateCw } from 'lucide-react';
import type { SheetProps } from '@/app/extensions';
import { type Layout, useSetting } from '@/db';
import { isSideways, rotationOf, type Vec } from '@/domain/geometry';
import { useMapStore } from '@/map';
import { Button, IconButton } from '@/ui/Button';
import type { LengthUnit } from '@/ui/format';
import { adjust, adjustHeight, heightNow, useEdits } from '../edits';
import {
  farSides,
  keptOnPlot,
  MIN_CM,
  type Plot,
  placedAt,
  placeOf,
  resized,
  sizeOf,
  turnedTo,
} from '../model/shape';
import { markOf, type Thing, usualHeight } from '../thing';
import { NUDGE_CM, nudge } from '../tool';
import { useThing } from '../use-thing';
import { LengthField, NumberGrid, TypedNumber } from './TypedNumber';

/** Beside the finger's way of doing it: every number typed, or changed a step at a time. */
export function SizeSection({ target }: SheetProps) {
  const found = useThing(target);
  const unit = useSetting('lengthUnit') ?? 'm';
  if (!found) return null;
  const { thing, layout } = found;
  if (thing.record.locked) {
    return <p>Locked, so that it stays as it is. Unlock it to move it or to change its size.</p>;
  }
  const plot = { w: layout.plot.widthCm, h: layout.plot.heightCm };
  return (
    <NumberGrid>
      <SizeFields thing={thing} plot={plot} unit={unit} />
      <PlaceFields thing={thing} plot={plot} unit={unit} />
      {thing.shape.type !== 'circle' && <AngleField thing={thing} />}
      <HeightField thing={thing} plot={plot} unit={unit} />
    </NumberGrid>
  );
}

interface FieldsProps {
  thing: Thing;
  plot: Plot;
  unit: LengthUnit;
}

/** Across and down as they are seen, whichever way the map and the thing itself are turned. */
function SizeFields({ thing, plot, unit }: FieldsProps) {
  const turn = useMapStore((s) => s.turn);
  const { shape } = thing;
  const { w, h } = sizeOf(shape);
  const resize = (size: 'w' | 'h') => (cm: number, isTyping: boolean) =>
    adjust(
      thing,
      'resize',
      (now, base) => {
        const next = { ...sizeOf(now), [size]: cm };
        return keptOnPlot(resized(base, next, farSides(base, turn)), plot);
      },
      { isTyping },
    );
  if (shape.type === 'circle') {
    return <LengthField label="Across" cm={w} plot={plot} unit={unit} onChange={resize('w')} />;
  }
  const fields = [
    <LengthField key="w" {...{ plot, unit }} label="Across" cm={w} onChange={resize('w')} />,
    <LengthField key="h" {...{ plot, unit }} label="Down" cm={h} onChange={resize('h')} />,
  ];
  if (!isSideways(shape, turn)) return fields;
  return [
    <LengthField key="h" {...{ plot, unit }} label="Across" cm={h} onChange={resize('h')} />,
    <LengthField key="w" {...{ plot, unit }} label="Down" cm={w} onChange={resize('w')} />,
  ];
}

function PlaceFields({ thing, plot, unit }: FieldsProps) {
  const turn = useMapStore((s) => s.turn);
  const mark = markOf(thing.target);
  const at = placeOf(thing.shape, plot, turn, mark);
  const place = (axis: 'x' | 'y') => (cm: number, isTyping: boolean) =>
    adjust(
      thing,
      'move',
      (now) => keptOnPlot(placedAt(now, { [axis]: cm }, plot, turn, mark), plot),
      { isTyping },
    );
  const what = mark === 'middle' ? 'Trunk from' : 'From';
  return (
    <>
      <LengthField {...{ plot, unit }} label={`${what} the left`} cm={at.x} onChange={place('x')} />
      <LengthField {...{ plot, unit }} label={`${what} the top`} cm={at.y} onChange={place('y')} />
    </>
  );
}

/** Nothing on an allotment is taller than its tallest tree. */
const TALLEST_CM = 3000;
/** Sheds, fences and hedges end well below this, so that a 30 for a cold frame is 30 cm. */
const TALLEST_OTHER_CM = 1000;

/** How tall it is, which is how much shade it gives. A path or a stump gives none. */
function HeightField({ thing, plot, unit }: FieldsProps) {
  const pending = useEdits((s) => s.height);
  const cm = heightNow(thing, pending) ?? usualHeight(thing);
  if (!cm) return null;
  return (
    <LengthField
      label="Height"
      cm={cm}
      plot={plot}
      unit={unit}
      longestCm={thing.target.kind === 'tree' ? TALLEST_CM : TALLEST_OTHER_CM}
      onChange={(next, isTyping) =>
        adjustHeight(thing, Math.min(Math.max(MIN_CM, next), TALLEST_CM), { isTyping })
      }
    />
  );
}

function AngleField({ thing }: { thing: Thing }) {
  return (
    <TypedNumber
      stacked
      label="Turned"
      unit="degrees"
      step={15}
      value={rotationOf(thing.shape)}
      onChange={(deg, isTyping) =>
        adjust(thing, 'turn', (_, base) => turnedTo(base, deg), { isTyping })
      }
    />
  );
}

// ── Within reach of a thumb ──────────────────────────────────────────────────

const ways = [
  { label: 'left', icon: ArrowLeft, by: { x: -1, y: 0 } },
  { label: 'up', icon: ArrowUp, by: { x: 0, y: -1 } },
  { label: 'down', icon: ArrowDown, by: { x: 0, y: 1 } },
  { label: 'right', icon: ArrowRight, by: { x: 1, y: 0 } },
] as const satisfies readonly { label: string; icon: unknown; by: Vec }[];

/** Shown while the sheet is at its lowest, so that the map stays in view. */
export function NudgePeek({ target }: SheetProps) {
  const found = useThing(target);
  const isRepeating = useEdits((s) => s.copying !== null);
  if (!found || isRepeating) return null;
  const { thing, layout } = found;
  if (thing.record.locked) return <p className="text-small">Locked in its place.</p>;
  return <Nudges thing={thing} layout={layout} />;
}

function Nudges({ thing, layout }: { thing: Thing; layout: Layout }) {
  return (
    // One row at any width: where it is narrow, the last button is as wide as the others.
    <div className="@container flex gap-3 pt-1">
      {ways.map(({ label, icon, by }) => (
        <IconButton
          key={label}
          raised
          icon={icon}
          label={`Move ${label} by ${NUDGE_CM} cm`}
          onClick={() => nudge(thing, by, NUDGE_CM, layout)}
        />
      ))}
      {thing.shape.type !== 'circle' && (
        <Button
          variant="secondary"
          icon={RotateCw}
          aria-label="Turn by 90 degrees"
          className="@max-[21.25rem]:w-12 @max-[21.25rem]:px-0 @max-[21.25rem]:[&_svg]:hidden ml-auto"
          onClick={() => adjust(thing, 'turn', (now) => turnedTo(now, rotationOf(now) + 90))}
        >
          90°
        </Button>
      )}
    </div>
  );
}
