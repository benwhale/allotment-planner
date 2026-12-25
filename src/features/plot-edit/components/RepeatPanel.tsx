import { useEffect, useMemo, useRef, useState } from 'react';
import { create } from 'zustand';
import type { SheetProps } from '@/app/extensions';
import { useSetting } from '@/db';
import { plural } from '@/domain/reasons';
import { useMapStore } from '@/map';
import { Stepper } from '@/ui/Fields';
import { repeat } from '../adding';
import { useEdits } from '../edits';
import { copiesOf, roomFor } from '../model/grid';
import { isClear, PATH_CM } from '../model/place';
import { footingOf, groundFor } from '../thing';
import { useThing } from '../use-thing';
import { LengthField } from './TypedNumber';

/** They stay as they were set last, because the paths of a plot are mostly alike. */
const useGaps = create(() => ({ gapAcross: PATH_CM, gapDown: PATH_CM }));

/** Copies of a thing in rows. The map shows where they will be while the numbers change. */
export function RepeatPanel({ target, onDone }: SheetProps & { onDone: () => void }) {
  const found = useThing(target);
  if (!found) return null;
  return <Repeat {...found} onDone={onDone} />;
}

function Repeat({
  thing,
  layout,
  onDone,
}: NonNullable<ReturnType<typeof useThing>> & { onDone: () => void }) {
  const unit = useSetting('lengthUnit') ?? 'm';
  const turn = useMapStore((s) => s.turn);
  const { target, shape } = thing;
  const footing = footingOf(thing);
  const ground = useMemo(() => groundFor(layout, footing), [layout, footing]);
  const gaps = useGaps();
  const { gapAcross, gapDown } = gaps;
  const room = roomFor(shape, { across: 1, down: 1, ...gaps }, ground, turn);
  // A row of two to begin with, so that there is something to see.
  const [wanted, setWanted] = useState(() =>
    room.across > 1 ? { across: 2, down: 1 } : { across: 1, down: 2 },
  );
  const across = Math.min(wanted.across, room.across);
  const down = Math.min(wanted.down, room.down);
  const copies = useMemo(
    () => copiesOf(shape, { across, down, gapAcross, gapDown }, ground, turn),
    [shape, across, down, gapAcross, gapDown, ground, turn],
  );
  const covered = copies.filter((copy) => !isClear(copy, ground)).length;
  const isBed = target.kind === 'bed';
  const label =
    copies.length === 0
      ? 'No room for more'
      : `Add ${isBed ? plural(copies.length, 'bed') : plural(copies.length, 'copy', 'copies')}`;

  // The map draws them and keeps all of them in view, and the buttons of the mode are for them.
  const isSaving = useRef(false);
  useEffect(() => {
    const make = async () => {
      // The second tap of two comes before the first is done, or before all this has gone.
      if (isSaving.current) return;
      isSaving.current = true;
      try {
        await repeat(target, copies);
      } catch (error) {
        // The shell says that it did not work. Here it can be tried again.
        isSaving.current = false;
        throw error;
      }
      onDone();
    };
    useEdits.setState({ copying: { shapes: copies, covered, label, make, leave: onDone } });
  }, [target, copies, covered, label, onDone]);
  useEffect(() => () => useEdits.setState({ copying: null }), []);

  const count = (label: string, key: 'across' | 'down', value: number) => (
    <Stepper
      stacked
      label={label}
      value={value}
      min={1}
      max={room[key]}
      onChange={(next) => setWanted({ across, down, [key]: next })}
    />
  );
  const gap = (label: string, key: 'gapAcross' | 'gapDown') => (
    <LengthField
      label={label}
      cm={gaps[key]}
      plot={ground.plot}
      unit={unit}
      onChange={(cm) => useGaps.setState({ [key]: Math.max(0, cm) })}
    />
  );
  return (
    <div className="grid grid-cols-2 gap-3">
      {count(isBed ? 'Beds across' : 'Across', 'across', across)}
      {count(isBed ? 'Beds down' : 'Down', 'down', down)}
      {gap('Gap across', 'gapAcross')}
      {gap('Gap down', 'gapDown')}
    </div>
  );
}
