import type { SheetProps } from '@/app/extensions';
import { type Layout, useLayout } from '@/db';
import { nameList } from '@/domain/tasks';
import type { Structure } from '@/domain/types';
import { type Butt, hasRoof, inWords, isButt, roofM2Of, roofOf, shedsWords } from '@/domain/water';
import { usePlotWater, useRoofSheds } from '@/services/water';
import { usePlotTime } from '@/services/weather';
import { Loading } from '@/ui/EmptyState';
import { SavedStepper, SelectField } from '@/ui/Fields';
import { More } from '@/ui/More';
import { SegmentedControl } from '@/ui/SegmentedControl';
import { SizeChoice } from './SizeChoice';
import { TipBlock } from './TipBlock';
import { useOpenTip } from './tips';
import { changeRoof, type FilledBy } from './writes';

/** How big a butt is, what fills it, and whether it could stand somewhere better. */
export function SizeSection({ target }: SheetProps) {
  const layout = useLayout();
  const moveTip = useOpenTip('move', target.id);
  const structure = layout?.structures.find((s) => s.id === target.id);
  if (!layout || !structure) return <Loading />;
  return (
    <div className="flex flex-col gap-5">
      <SizeChoice structure={structure} />
      {isButt(structure) && <WhatFillsIt butt={structure} layout={layout} />}
      {moveTip && <TipBlock key={moveTip.key} tip={moveTip} canTurnDown />}
    </div>
  );
}

/** What stands in the list of roofs for a roof that is not on the plot, and for none. */
const ELSEWHERE = 'elsewhere';
const NONE = 'none';
/** A small shed, to start from. */
const SMALL_ROOF_M2 = 4;

function WhatFillsIt({ butt, layout }: { butt: Butt; layout: Layout }) {
  const { butts } = usePlotWater();
  const now = usePlotTime();
  const { roofStructureId, roofAreaM2 } = butt.butt;
  const { structures } = layout;
  const roof = roofOf(butt, structures);
  // The share of a roof that has gone brings nothing. Without a name, the roof is not on the plan.
  const isElsewhere = roofStructureId === undefined && roofAreaM2 !== undefined;
  const catchesM2 = butts.get(butt.id)?.roofM2 ?? 0;
  const sheds = useRoofSheds(catchesM2);
  const change = (filledBy: FilledBy) => void changeRoof(butt, filledBy, layout, butts, now);
  const sharers = structures
    .filter(isButt)
    .filter((other) => roof && other !== butt && other.butt.roofStructureId === roof.id)
    .filter((other) => roofAreaM2 === undefined && other.butt.roofAreaM2 === undefined);
  return (
    <>
      <SelectField
        label="What fills it"
        value={roof?.id ?? (isElsewhere ? ELSEWHERE : NONE)}
        options={[
          ...structures
            .filter(hasRoof)
            .map((r) => ({ value: r.id, label: `The roof of ${inWords(r)}` })),
          { value: ELSEWHERE, label: 'A roof that is not on the plan' },
          { value: NONE, label: 'I fill it myself' },
        ]}
        onChange={(chosen) =>
          change(
            chosen === NONE
              ? {}
              : chosen === ELSEWHERE
                ? { roofAreaM2: roofAreaM2 ?? SMALL_ROOF_M2 }
                : { roofStructureId: chosen },
          )
        }
      />
      {roof && <ShareOfRoof roof={roof} roofAreaM2={roofAreaM2} onChange={change} />}
      {isElsewhere && (
        <RoofArea roofM2={roofAreaM2} onSave={(areaM2) => change({ roofAreaM2: areaM2 })} />
      )}
      {catchesM2 > 0 && sheds && (
        <p>
          That brings {shedsWords(sheds)}.
          {sharers.length > 0 && ` It shares that with ${nameList(sharers.map((b) => b.name))}.`}
        </p>
      )}
    </>
  );
}

/** A gutter along one side of a ridge gets the rain of that side alone. */
function ShareOfRoof({
  roof,
  roofAreaM2,
  onChange,
}: {
  roof: Structure;
  roofAreaM2: number | undefined;
  onChange: (filledBy: FilledBy) => void;
}) {
  const wholeM2 = roofM2Of(roof);
  const halfM2 = tenths(wholeM2 / 2);
  const value = roofAreaM2 === undefined ? 'all' : roofAreaM2 === halfM2 ? 'half' : '';
  const filledBy = { roofStructureId: roof.id };
  return (
    <div className="flex flex-col gap-2">
      <SegmentedControl
        label="How much of the roof drains into it"
        showLabel
        value={value}
        options={[
          { value: 'all', label: 'All of it' },
          { value: 'half', label: 'One side' },
        ]}
        onChange={(share) =>
          onChange(share === 'half' ? { ...filledBy, roofAreaM2: halfM2 } : filledBy)
        }
      />
      <More label="Say it in square metres" isOpen={value === ''}>
        <RoofArea
          roofM2={roofAreaM2 ?? wholeM2}
          onSave={(areaM2) => onChange({ ...filledBy, roofAreaM2: areaM2 })}
        />
      </More>
    </div>
  );
}

const RoofArea = ({ roofM2, onSave }: { roofM2: number; onSave: (areaM2: number) => void }) => (
  <SavedStepper
    label="Roof, seen from above"
    unit="m²"
    value={roofM2}
    decimals={1}
    min={0.5}
    max={500}
    step={0.5}
    onSave={onSave}
  />
);

const tenths = (n: number) => Math.round(n * 10) / 10;
