import { TriangleAlert } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ModeSheet } from '@/app/shell';
import { useSetting } from '@/db';
import { normaliseDeg } from '@/domain/geometry';
import { listOf } from '@/domain/reasons';
import { type MapLayout, useMapStore } from '@/map';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { SelectField } from '@/ui/Fields';
import { Notice } from '@/ui/Notice';
import { flush, useEdits } from '../edits';
import type { Corner } from '../model/form';
import { compassPoint, headingOf } from '../model/north';
import { seenSize } from '../model/plot-size';
import {
  changeGround,
  LARGEST_CM,
  moveAllIn,
  plotNow,
  resizePlot,
  thingsOutside,
  turnNorth,
} from '../plot';
import type { Thing } from '../thing';
import { cornerFrom, cornerOptions, keyOfCorner, surfaceOptions } from '../words';
import { LengthField, TypedNumber } from './TypedNumber';

/** Where north is on the screen, going round from the top. */
const placesOfNorth = [
  'at the top',
  'at the top right',
  'on the right',
  'at the bottom right',
  'at the bottom',
  'at the bottom left',
  'on the left',
  'at the top left',
] as const;
const placeOfNorth = (heading: number) =>
  placesOfNorth[Math.round(normaliseDeg(-heading) / 45) % 8];

/** Things that a notice names, before it only counts them. */
const MOST_NAMES = 4;

/** The plot itself: how large it is, what lies between the beds, and where its north is. */
export function PlotSheet({
  open,
  onClose,
  layout,
}: {
  open: boolean;
  onClose: () => void;
  layout: MapLayout;
}) {
  const [size, setSize] = useState<'peek' | 'half' | 'full'>('half');
  const [stays, setStays] = useState<Corner>({ x: -1, y: -1 });
  const unit = useSetting('lengthUnit') ?? 'm';
  const turn = useMapStore((s) => s.turn);
  const draft = useEdits((s) => s.plot);
  const { widthCm: w, heightCm: h, northBearingDeg } = plotNow(layout.plot, draft);
  const seen = seenSize({ w, h }, turn);
  const heading = headingOf(northBearingDeg, turn);
  const outside = thingsOutside(layout);

  // The whole of it stays in view above the sheet, to see on which side it grows.
  useEffect(() => {
    if (!open) return;
    const { setShowsWhole, goHome } = useMapStore.getState();
    setShowsWhole(true);
    goHome(); // also for somebody who had come close to something
    return () => {
      setShowsWhole(false);
      void flush(); // a number may still be half typed
    };
  }, [open]);

  const side = (label: string, key: 'w' | 'h') => (
    <LengthField
      label={label}
      cm={seen[key]}
      plot={{ w, h }}
      unit={unit}
      longestCm={LARGEST_CM}
      onChange={(cm, isTyping) =>
        resizePlot(layout, { ...seen, [key]: cm }, { stays, turn, isTyping })
      }
    />
  );
  return (
    <ModeSheet
      open={open}
      onClose={onClose}
      title="The plot"
      size={size}
      onSizeChange={setSize}
      peek={
        <p className="text-small text-ink-muted">
          How large it is, its ground, and where north is.
        </p>
      }
    >
      <div className="flex flex-col gap-5">
        <Card title="Size">
          <div className="flex flex-col gap-3">
            <div className="grid grid-cols-2 gap-3">
              {side('Across', 'w')}
              {side('Down', 'h')}
            </div>
            <SelectField
              label="Corner that stays where it is"
              hint="Everything on the plot keeps its distance from it."
              value={keyOfCorner(stays)}
              options={cornerOptions}
              onChange={(key) => setStays(cornerFrom(key))}
            />
          </div>
        </Card>
        {/* Below the numbers that it comes of, so that they stay under the thumb. */}
        {outside.length > 0 && <Outside things={outside} />}
        <Card title="Ground">
          <SelectField
            label="What lies between the beds"
            value={layout.plot.ground}
            options={surfaceOptions}
            onChange={(ground) => void changeGround(layout.plot, ground)}
          />
        </Card>
        <Card title="North">
          <div className="flex flex-col gap-3">
            <TypedNumber
              label="The top of the map faces"
              unit="degrees"
              step={5}
              value={heading}
              onChange={(deg, isTyping) => turnNorth(layout, deg, { turn, isTyping })}
            />
            <p>
              That is about {compassPoint(heading)}, so north is {placeOfNorth(heading)}.
            </p>
            <p className="text-small text-ink-muted">
              Stand on the plot and point your phone the way that the top of the map goes. Its
              compass shows this number.
            </p>
          </div>
        </Card>
      </div>
    </ModeSheet>
  );
}

/** Names a few of the things that reach over the edge, and offers to move those that it may move. */
function Outside({ things }: { things: readonly Thing[] }) {
  const names = things.map(({ name }) => name);
  const isOne = names.length === 1;
  const them = isOne ? 'it' : 'them';
  const canMove = things.some(({ record }) => !record.locked);
  const named =
    names.length > MOST_NAMES + 1
      ? [...names.slice(0, MOST_NAMES), `${names.length - MOST_NAMES} more`]
      : names;
  return (
    <Notice
      icon={TriangleAlert}
      title={isOne ? 'Something is over the edge' : 'Some things are over the edge'}
      action={
        canMove && (
          <Button variant="secondary" onClick={() => void moveAllIn()}>
            Move onto the plot
          </Button>
        )
      }
    >
      {listOf(named, 'and')} {isOne ? 'does' : 'do'} not stand wholly on the plot.{' '}
      {canMove ? `Move ${them}` : `Unlock ${them} to move ${them}`}, or make the plot larger.
    </Notice>
  );
}
