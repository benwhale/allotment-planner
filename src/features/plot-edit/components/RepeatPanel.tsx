import { useEffect, useMemo, useState } from 'react';
import { create } from 'zustand';
import type { SheetProps } from '@/app/extensions';
import { useSetting } from '@/db';
import { boundsOfPoints, outline } from '@/domain/geometry';
import { plural } from '@/domain/reasons';
import type { Shape } from '@/domain/types';
import { useMapStore } from '@/map';
import { Button } from '@/ui/Button';
import { Stepper } from '@/ui/Fields';
import { repeat } from '../adding';
import { useEdits } from '../edits';
import { copiesOf, roomFor } from '../model/grid';
import { isFree, PATH_CM } from '../model/place';
import { groundOf } from '../thing';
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
  const { shape } = thing;
  const ground = useMemo(() => groundOf(layout), [layout]);
  const { plot } = ground;
  const gaps = useGaps();
  const { gapAcross, gapDown } = gaps;
  const room = roomFor(shape, { across: 1, down: 1, ...gaps }, plot, turn);
  // A row of two to begin with, so that there is something to see.
  const [wanted, setWanted] = useState(() =>
    room.across > 1 ? { across: 2, down: 1 } : { across: 1, down: 2 },
  );
  const across = Math.min(wanted.across, room.across);
  const down = Math.min(wanted.down, room.down);
  const copies = useMemo(
    () => copiesOf(shape, { across, down, gapAcross, gapDown }, plot, turn),
    [shape, across, down, gapAcross, gapDown, plot, turn],
  );
  usePreview(shape, copies);
  const covered = copies.filter((copy) => !isFree(copy, ground)).length;
  const isBed = thing.target.kind === 'bed';

  const count = (label: string, key: 'across' | 'down', value: number) => (
    <Stepper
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
      plot={plot}
      unit={unit}
      onChange={(cm) => useGaps.setState({ [key]: Math.max(0, cm) })}
    />
  );
  return (
    <div className="flex flex-col gap-3">
      {count(isBed ? 'Beds across' : 'Across', 'across', across)}
      {count(isBed ? 'Beds down' : 'Down', 'down', down)}
      {gap('Gap across', 'gapAcross')}
      {gap('Gap down', 'gapDown')}
      {covered > 0 && (
        <p>
          {covered === 1 ? 'One of them lies' : `${covered} of them lie`} on top of something that
          is there already.
        </p>
      )}
      <Button
        block
        disabled={copies.length === 0}
        onClick={() => void repeat(thing, copies).then(onDone)}
      >
        {copies.length === 0
          ? 'There is no room for more'
          : `Add ${isBed ? plural(copies.length, 'bed') : plural(copies.length, 'copy', 'copies')}`}
      </Button>
    </div>
  );
}

/** Draws the copies on the map, and keeps all of them in view. */
function usePreview(shape: Shape, copies: readonly Shape[]): void {
  useEffect(() => {
    useEdits.setState({ copies });
    const box = boundsOfPoints([shape, ...copies].flatMap(outline));
    useMapStore.getState().reveal({ type: 'rect', ...box });
  }, [shape, copies]);
  useEffect(() => () => useEdits.setState({ copies: [] }), []);
}
