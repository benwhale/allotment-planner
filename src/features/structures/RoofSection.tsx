import type { SheetProps } from '@/app/extensions';
import { useSheet } from '@/app/shell';
import { useLayout } from '@/db';
import { fullnessWords, inWords, isButt, levelWords, roofM2Of, shedsWords } from '@/domain/water';
import { usePlotWater, useRoofSheds } from '@/services/water';
import { List, ListRow } from '@/ui/Card';
import { Loading } from '@/ui/EmptyState';
import { Stamp } from '@/ui/Stamp';
import { ButtGauge } from '@/ui/Water';
import { TipBlock } from './TipBlock';
import { useTips } from './tips';

/** What the roof of a shed, greenhouse or polytunnel sheds, and where it goes or could go. */
export function RoofSection({ target }: SheetProps) {
  const layout = useLayout();
  const { butts } = usePlotWater();
  const { open } = useSheet();
  const tips = useTips();
  const roof = layout?.structures.find((s) => s.id === target.id);
  const sheds = useRoofSheds(roof ? roofM2Of(roof) : 0);
  if (!layout || !roof || !sheds || !tips) return <Loading />;
  const filled = layout.structures
    .filter(isButt)
    .filter(({ butt }) => butt.roofStructureId === roof.id);
  // Whether it fills a butt that stands beside it is asked in the sheet of that butt.
  const own = tips.filter((tip) => tip.roofId === roof.id && tip.kind !== 'link');
  return (
    <div className="flex flex-col gap-5">
      <p>The roof sheds {shedsWords(sheds)}.</p>
      {filled.length > 0 && (
        <List label="Water butts it fills">
          {filled.map(({ id, name }) => {
            const level = butts.get(id);
            return (
              <ListRow
                key={id}
                title={name}
                detail={level && levelWords(level)}
                aside={
                  level && (
                    <Stamp
                      tone="water"
                      mark={<ButtGauge fill={level.levelL / level.capacityL} className="size-4" />}
                    >
                      {fullnessWords(level)}
                    </Stamp>
                  )
                }
                onSelect={() => open({ kind: 'structure', id })}
              />
            );
          })}
        </List>
      )}
      {own.map((tip) => (
        <TipBlock key={tip.key} tip={tip} />
      ))}
    </div>
  );
}

/** On the sheet at its lowest, for a roof that fills no butt yet. */
export function RoofPeek({ target }: SheetProps) {
  const tip = useTips()?.find((t) => t.kind === 'add' && t.roofId === target.id);
  const roof = useLayout()?.structures.find((s) => s.id === target.id);
  if (!tip || !roof) return null;
  return <p className="text-small">A water butt by {inWords(roof)} would fill itself.</p>;
}
