import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp } from 'lucide-react';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { SheetProps } from '@/app/extensions';
import { useSetting } from '@/db';
import type { Vec } from '@/domain/geometry';
import type { Polygon, Shape } from '@/domain/types';
import { isDeepEqual, type MapTurn, useMapStore } from '@/map';
import { Button, IconButton } from '@/ui/Button';
import { cn } from '@/ui/cn';
import { type NumberEntry, SelectField } from '@/ui/Fields';
import { formatLength, type LengthUnit } from '@/ui/format';
import { SegmentedControl } from '@/ui/SegmentedControl';
import { adjust, useEdits } from '../edits';
import { asForm, ellOf, type Form, formOf, missingCorner, withMissing } from '../model/form';
import { inFrame, type Plot, toPlot, withCornerMoved } from '../model/shape';
import { lengthOf, letterOf, withCornerAdded, withoutCorner, withSideLength } from '../model/sides';
import { canBeRound, isFreed, type Thing } from '../thing';
import { NUDGE_CM } from '../tool';
import { useThing } from '../use-thing';
import { cornerFrom, cornerOptions, keyOfCorner, sideWords } from '../words';
import { OutlinePicture } from './OutlinePicture';
import { LengthField } from './TypedNumber';

const forms: readonly { value: Form; label: string }[] = [
  { value: 'rect', label: 'Rectangle' },
  { value: 'ell', label: 'L-shape' },
  { value: 'round', label: 'Round' },
  { value: 'own', label: 'Odd' },
];

/** Room for the title of the sheet, the picture and a row of fields, one below the other. */
const LEAST_PX = 440;
const onVisibleChange = (tell: () => void) => {
  const seen = window.visualViewport ?? window;
  seen.addEventListener('resize', tell);
  return () => seen.removeEventListener('resize', tell);
};
/** Not on a phone held sideways, nor on a small one while its keyboard is up. */
const useHasRoom = () =>
  useSyncExternalStore(
    onVisibleChange,
    () => (window.visualViewport?.height ?? window.innerHeight) >= LEAST_PX,
  );

/** What the outline is, and every side and corner of one that is more than so wide and so long. */
export function ShapeSection({ target }: SheetProps) {
  const found = useThing(target);
  const unit = useSetting('lengthUnit') ?? 'm';
  const freed = useEdits((s) => s.freed);
  const corner = useEdits((s) => s.corner);
  const turn = useMapStore((s) => s.turn);
  /** The side whose length has the focus. */
  const [marked, setMarked] = useState<number | null>(null);
  /** What to know of the last length, for as long as the outline is what came of it. */
  const [note, setNote] = useState<{ text: string; shape: Shape } | null>(null);
  /** The shapes that choosing a form has led through, so that the way back is to the same ones. */
  const tried = useRef<Shape[]>([]);
  const hasRoom = useHasRoom();
  if (!found) return null;
  const { thing, layout } = found;
  if (thing.record.locked) {
    return <p>Locked, so that it stays as it is. Unlock it to change its shape.</p>;
  }
  const { shape } = thing;
  const form = isFreed(thing, freed) ? 'own' : formOf(shape);
  const plot = { w: layout.plot.widthCm, h: layout.plot.heightCm };
  const choose = (next: Form) => {
    useEdits.setState({ freed: next === 'own' ? target.id : null });
    adjust(thing, 'shape', (now) => {
      // Once it has been changed in any other way, the earlier ones are of no use.
      const known = tried.current.some((shape) => isDeepEqual(shape, now)) ? tried.current : [now];
      const made = known.find((shape) => formOf(shape) === next) ?? asForm(now, next, turn);
      tried.current = known.includes(made) ? known : [...known, made];
      return made;
    });
  };
  return (
    <div className="flex flex-col gap-4">
      <SegmentedControl
        label="Shape"
        value={form}
        options={forms.filter(({ value }) => value !== 'round' || canBeRound(thing))}
        onChange={choose}
      />
      {shape.type === 'polygon' && (
        <>
          {form === 'ell' && <MissingCorner thing={thing} shape={shape} turn={turn} />}
          <div
            className={cn(
              'bg-surface py-1',
              // Where the sheet leaves the map in view, the map has the letters. So the picture stays
              // only when nothing of the sheet is hidden below the screen.
              hasRoom && 'sticky top-[calc(var(--sheet-hidden,0px)*-1)] z-10',
            )}
          >
            <OutlinePicture shape={shape} turn={turn} side={marked} corner={corner} />
            <p role="status" className="text-small">
              {note && isDeepEqual(note.shape, shape)
                ? note.text
                : 'Measure each side, and type it in.'}
            </p>
          </div>
          <div
            className={cn(
              'flex flex-col gap-4',
              '[&_:is(button,input,select)]:scroll-mb-4',
              // Whatever gets the focus comes clear of the picture, with its label.
              hasRoom && '[&_:is(button,input,select)]:scroll-mt-56',
            )}
          >
            <Sides
              thing={thing}
              shape={shape}
              turn={turn}
              plot={plot}
              unit={unit}
              onFocus={setMarked}
              onNote={(text, shape) => setNote(text ? { text, shape } : null)}
            />
            {form === 'own' && <Corners thing={thing} shape={shape} turn={turn} unit={unit} />}
          </div>
        </>
      )}
    </div>
  );
}

interface PartProps {
  thing: Thing;
  shape: Polygon;
  turn: MapTurn;
}

/** The polygon that a change makes of the present shape, which stays as it is if it cannot be. */
const polygonOf =
  (make: (now: Polygon) => Polygon | null) =>
  (now: Shape): Shape =>
    (now.type === 'polygon' && make(now)) || now;

// ── L-shapes ─────────────────────────────────────────────────────────────────

function MissingCorner({ thing, shape, turn }: PartProps) {
  const ell = ellOf(shape);
  if (!ell) return null;
  return (
    <SelectField
      label="Missing corner"
      value={keyOfCorner(missingCorner(shape, ell, turn))}
      options={cornerOptions}
      onChange={(key) =>
        adjust(
          thing,
          'shape',
          polygonOf((now) => {
            const present = ellOf(now);
            return present && withMissing(now, present, cornerFrom(key), turn);
          }),
        )
      }
    />
  );
}

// ── Sides ────────────────────────────────────────────────────────────────────

function Sides({
  thing,
  shape,
  turn,
  plot,
  unit,
  onFocus,
  onNote,
}: PartProps & {
  plot: Plot;
  unit: LengthUnit;
  /** Which of them has the focus, if any. */
  onFocus: (side: number | null) => void;
  /** What a length has done to another, or why it is not to be, with the outline there is now. */
  onNote: (text: string | null, shape: Shape) => void;
}) {
  /** Those that are as the tape says, the last one last. They keep their lengths if they can. */
  const measured = useRef<number[]>([]);
  const ell = ellOf(shape);
  const corners = ell ? keyOfCorner(ell.missing) : shape.points.length;
  // biome-ignore lint/correctness/useExhaustiveDependencies: with another corner, the letters are of other sides
  useEffect(() => {
    measured.current = [];
  }, [corners]);
  const setLength = (side: number, cm: number, isTyping: boolean, entry?: NumberEntry) => {
    const others = measured.current.filter((s) => s !== side);
    const from = (base: Shape) =>
      base.type === 'polygon' ? withSideLength(base, side, cm, { typed: others, turn }) : null;
    const { now, base } = adjust(
      thing,
      'shape',
      // Half a number often is no length for it, and the rest of it may be on its way.
      (now, base) => from(base) ?? (entry === 'typed' ? base : now),
      { isTyping, part: `side ${side}` },
    );
    measured.current = from(base) ? [...others, side] : others;
    if (!isTyping) onNote(sideWords(base, from(base), { side, cm, typed: others, unit }), now);
  };
  return (
    <div className="grid grid-cols-2 gap-3">
      {shape.points.map((_, side) => (
        // biome-ignore lint/a11y/noStaticElementInteractions: it only hears of the focus
        <div
          // biome-ignore lint/suspicious/noArrayIndexKey: a side is known by its number
          key={side}
          onFocus={() => onFocus(side)}
          onBlur={() => {
            onFocus(null);
            // Whoever leaves the number as it is has read the same on the tape.
            measured.current = [...measured.current.filter((s) => s !== side), side];
          }}
        >
          <LengthField
            label={`Side ${letterOf(side)}`}
            cm={lengthOf(shape, side)}
            plot={plot}
            unit={unit}
            onChange={(...change) => setLength(side, ...change)}
          />
        </div>
      ))}
    </div>
  );
}

// ── Corners ──────────────────────────────────────────────────────────────────

const ways = [
  { label: 'left', icon: ArrowLeft, by: { x: -1, y: 0 } },
  { label: 'up', icon: ArrowUp, by: { x: 0, y: -1 } },
  { label: 'down', icon: ArrowDown, by: { x: 0, y: 1 } },
  { label: 'right', icon: ArrowRight, by: { x: 1, y: 0 } },
] as const satisfies readonly { label: string; icon: unknown; by: Vec }[];

/** The two sides that meet in a corner: side A ends in the corner that side B begins with. */
const betweenWords = (corner: number, count: number) =>
  `Between ${letterOf((corner + count - 1) % count)} and ${letterOf(corner)}`;

function Corners({ thing, shape, turn, unit }: PartProps & { unit: LengthUnit }) {
  const count = shape.points.length;
  const chosen = useEdits((s) => s.corner);
  const corner = chosen === null ? 1 : Math.min(chosen, count - 1);
  // The map marks the one that the arrows move.
  useEffect(() => useEdits.setState({ corner }), [corner]);
  useEffect(() => () => useEdits.setState({ corner: null }), []);

  const move = (seen: Vec) => {
    const by = toPlot({ x: seen.x * NUDGE_CM, y: seen.y * NUDGE_CM }, turn);
    adjust(
      thing,
      'shape',
      polygonOf((now) => withCornerMoved(now, corner, inFrame(now, by), true)),
      { part: `corner ${corner}` },
    );
  };
  const sides = shape.points.flatMap((_, side) =>
    withCornerAdded(shape, side) ? [{ side, cm: lengthOf(shape, side) }] : [],
  );
  const longest = sides.toSorted((a, b) => b.cm - a.cm)[0]?.side;
  const [wanted, setWanted] = useState<number | null>(null);
  const split = sides.some(({ side }) => side === wanted) ? wanted : longest;
  const change = (make: (now: Polygon) => Polygon | null, next: number) => {
    adjust(thing, 'shape', polygonOf(make), { part: 'corners' });
    useEdits.setState({ corner: next });
    setWanted(null);
  };
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-end gap-3">
        <div className="min-w-0 flex-1">
          <SelectField
            label="Corner"
            value={String(corner)}
            options={shape.points.map((_, i) => ({
              value: String(i),
              label: betweenWords(i, count),
            }))}
            onChange={(value) => useEdits.setState({ corner: Number(value) })}
          />
        </div>
        <Button
          variant="secondary"
          aria-label="Remove the corner"
          disabled={!withoutCorner(shape, corner)}
          onClick={() => change((now) => withoutCorner(now, corner), Math.max(0, corner - 1))}
        >
          Remove
        </Button>
      </div>
      <div>
        {/* The arrows at the top of the sheet look the same, and move all of it. */}
        <p className="mb-1 text-small font-semibold">Move this corner</p>
        <div className="flex gap-3">
          {ways.map(({ label, icon, by }) => (
            <IconButton
              key={label}
              raised
              icon={icon}
              label={`Move the corner ${label} by ${NUDGE_CM} cm`}
              onClick={() => move(by)}
            />
          ))}
        </div>
      </div>
      {split !== undefined && split !== null && (
        <div className="flex items-end gap-3">
          <div className="min-w-0 flex-1">
            <SelectField
              label="New corner in the middle of"
              value={String(split)}
              options={sides.map(({ side, cm }) => ({
                value: String(side),
                label: `Side ${letterOf(side)}, ${formatLength(cm, unit)}`,
              }))}
              onChange={(value) => setWanted(Number(value))}
            />
          </div>
          <Button
            variant="secondary"
            aria-label="Add a corner"
            onClick={() => change((now) => withCornerAdded(now, split), split + 1)}
          >
            Add
          </Button>
        </div>
      )}
    </div>
  );
}
