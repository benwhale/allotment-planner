import type { SheetProps } from '@/app/extensions';
import { useLayout } from '@/db';
import type { Structure } from '@/domain/types';
import { type Butt, hasRoof, inWords, isButt, roofM2Of, shedsWords } from '@/domain/water';
import { useRoofSheds } from '@/services/water';
import { Loading } from '@/ui/EmptyState';
import { SavedStepper, SelectField } from '@/ui/Fields';
import { More } from '@/ui/More';
import { SegmentedControl } from '@/ui/SegmentedControl';
import { SizeChoice } from './SizeChoice';
import { TipBlock } from './TipBlock';
import { useOpenTip } from './tips';
import { setRoof } from './writes';

/** How big a butt is, what fills it, and whether it could stand somewhere better. */
export function SizeSection({ target }: SheetProps) {
  const layout = useLayout();
  const moveTip = useOpenTip('move', target.id);
  const structure = layout?.structures.find((s) => s.id === target.id);
  if (!layout || !structure) return <Loading />;
  return (
    <div className="flex flex-col gap-5">
      <SizeChoice structure={structure} />
      {isButt(structure) && <FilledBy butt={structure} roofs={layout.structures.filter(hasRoof)} />}
      {moveTip && <TipBlock tip={moveTip} canTurnDown />}
    </div>
  );
}

/** What stands in the list of roofs for a roof that is not on the plot, and for none. */
const ELSEWHERE = 'elsewhere';
const NONE = 'none';
/** A small shed, to start from. */
const SMALL_ROOF_M2 = 4;

function FilledBy({ butt, roofs }: { butt: Butt; roofs: readonly Structure[] }) {
  const { roofStructureId, roofAreaM2 } = butt.butt;
  const roof = roofs.find((s) => s.id === roofStructureId);
  const catchesM2 = roofAreaM2 ?? (roof ? roofM2Of(roof) : 0);
  const sheds = useRoofSheds(catchesM2);
  return (
    <>
      <SelectField
        label="What fills it"
        value={roof?.id ?? (roofAreaM2 === undefined ? NONE : ELSEWHERE)}
        options={[
          ...roofs.map((r) => ({ value: r.id, label: `The roof of ${inWords(r)}` })),
          { value: ELSEWHERE, label: 'A roof that is not on the plan' },
          { value: NONE, label: 'I fill it myself' },
        ]}
        onChange={(chosen) =>
          void setRoof(
            butt,
            chosen === NONE
              ? {}
              : chosen === ELSEWHERE
                ? { roofAreaM2: roofAreaM2 ?? SMALL_ROOF_M2 }
                : { roofStructureId: chosen },
          )
        }
      />
      {roof && <ShareOfRoof butt={butt} roof={roof} />}
      {!roof && roofAreaM2 !== undefined && (
        <RoofArea butt={butt} roofM2={roofAreaM2} filledBy={{}} />
      )}
      {catchesM2 > 0 && sheds && <p>That brings {shedsWords(sheds)}.</p>}
    </>
  );
}

/** A gutter along one side of a ridge gets the rain of that side alone. */
function ShareOfRoof({ butt, roof }: { butt: Butt; roof: Structure }) {
  const { roofAreaM2 } = butt.butt;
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
          void setRoof(butt, share === 'half' ? { ...filledBy, roofAreaM2: halfM2 } : filledBy)
        }
      />
      <More label="Say it in square metres" isOpen={value === ''}>
        <RoofArea butt={butt} roofM2={roofAreaM2 ?? wholeM2} filledBy={filledBy} />
      </More>
    </div>
  );
}

function RoofArea({
  butt,
  roofM2,
  filledBy,
}: {
  butt: Butt;
  roofM2: number;
  filledBy: { roofStructureId?: string };
}) {
  return (
    <SavedStepper
      label="Roof, seen from above"
      unit="m²"
      value={roofM2}
      decimals={1}
      min={0.5}
      max={500}
      step={0.5}
      onSave={(roofAreaM2) => void setRoof(butt, { ...filledBy, roofAreaM2 })}
    />
  );
}

const tenths = (n: number) => Math.round(n * 10) / 10;
