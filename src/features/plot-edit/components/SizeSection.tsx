import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, RotateCw } from 'lucide-react';
import { useState } from 'react';
import type { SheetProps } from '@/app/extensions';
import { type Layout, useSetting } from '@/db';
import { rotationOf, type Vec } from '@/domain/geometry';
import { useMapStore } from '@/map';
import { Button, IconButton } from '@/ui/Button';
import { Stepper } from '@/ui/Fields';
import type { LengthUnit } from '@/ui/format';
import { adjust, endTyping } from '../edits';
import {
  farSides,
  isSideways,
  keptOnPlot,
  type Plot,
  placedAt,
  placeOf,
  resized,
  sizeOf,
  turnedTo,
} from '../model/shape';
import { fromTyped, toTyped, typedUnits } from '../model/typed';
import { markOf, type Thing } from '../thing';
import { NUDGE_CM, nudge } from '../tool';
import { useThing } from '../use-thing';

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
    <div className="flex flex-col gap-3">
      <SizeFields thing={thing} plot={plot} unit={unit} />
      <PlaceFields thing={thing} plot={plot} unit={unit} />
      {thing.shape.type !== 'circle' && <AngleField thing={thing} />}
    </div>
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

function LengthField({
  label,
  cm,
  plot,
  unit,
  onChange,
}: {
  label: string;
  cm: number;
  plot: Plot;
  unit: LengthUnit;
  onChange: (cm: number, isTyping: boolean) => void;
}) {
  const { label: unitLabel, step } = typedUnits[unit];
  const toCm = (value: number) => fromTyped(value, unit, Math.max(plot.w, plot.h));
  return (
    <TypedNumber
      label={label}
      unit={unitLabel}
      step={step}
      value={toTyped(cm, unit)}
      // Below nought an iPhone brings up letters, because its number keys have no minus. Only what
      // stands off the plot has such a place.
      min={Math.min(0, toTyped(cm, unit))}
      onChange={(value, isTyping) => onChange(toCm(value), isTyping)}
    />
  );
}

function AngleField({ thing }: { thing: Thing }) {
  return (
    <TypedNumber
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

/**
 * A stepper whose number stays as it is typed until typing ends, even while what comes of it is
 * something else: a bed is never 0 cm wide, but 0.5 starts with a nought.
 */
function TypedNumber({
  label,
  unit,
  step,
  value,
  min,
  onChange,
}: {
  label: string;
  unit: string;
  step: number;
  value: number;
  min?: number;
  onChange: (value: number, isTyping: boolean) => void;
}) {
  const [typed, setTyped] = useState<number | null>(null);
  const change = (next: number, isTyping: boolean) => {
    setTyped(isTyping ? next : null);
    onChange(next, isTyping);
  };
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: it only hears of the field losing the focus
    <div
      onBlurCapture={(e) => {
        // Another app has come in front, and the field still has the focus of the page. Whoever is
        // off to look up a number comes back to type the rest of it.
        if (document.activeElement === e.target) e.stopPropagation();
      }}
      onBlur={() => {
        // An emptied field takes its number back without a commit, but typing has ended there too.
        setTyped(null);
        endTyping();
      }}
    >
      <Stepper
        label={label}
        unit={unit}
        step={step}
        min={min}
        value={typed ?? value}
        onChange={(next) => change(next, true)}
        onCommit={(next) => change(next, false)}
      />
    </div>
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
  if (!found) return null;
  const { thing, layout } = found;
  if (thing.record.locked) return <p className="text-small">Locked in its place.</p>;
  return <Nudges thing={thing} layout={layout} />;
}

function Nudges({ thing, layout }: { thing: Thing; layout: Layout }) {
  return (
    <div className="flex flex-wrap gap-3 pt-1">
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
          className="ml-auto"
          onClick={() => adjust(thing, 'turn', (now) => turnedTo(now, rotationOf(now) + 90))}
        >
          90°
        </Button>
      )}
    </div>
  );
}
