import { saved, useSheet } from '@/app/shell';
import { useLayout } from '@/db';
import { inWords, isButt } from '@/domain/water';
import { usePlotTime } from '@/services/weather';
import { Button } from '@/ui/Button';
import type { Tip } from './tips';
import { dismissTip, moveTo, putButt, setRoof } from './writes';

/** What the button that does it says, over the map and in a sheet, and the one that turns it down. */
export const verbs: Record<Tip['kind'], { onMap: string; inSheet: string; no: string }> = {
  link: { onMap: 'Yes, it does', inSheet: 'Yes, it does', no: 'No' },
  add: { onMap: 'Put it here', inSheet: 'Put it there', no: 'Not needed' },
  'add-capacity': { onMap: 'Put it here', inSheet: 'Put it there', no: 'Not needed' },
  move: { onMap: 'Move it here', inSheet: 'Move it there', no: 'Leave it there' },
  'no-roof': { onMap: 'Put it here', inSheet: 'Put it there', no: 'Not needed' },
};

/** What to do about a water butt and why, with a button that does it. */
export function TipBlock({ tip, canTurnDown = false }: { tip: Tip; canTurnDown?: boolean }) {
  const act = useTipAction();
  const { inSheet } = verbs[tip.kind];
  const canAct = tip.kind === 'link' || tip.spot !== undefined;
  return (
    <div className="flex flex-col items-start gap-2">
      <p className="font-semibold">{tip.title}</p>
      <p>{tip.why}</p>
      <div className="flex flex-wrap gap-x-2">
        {canAct && (
          <Button variant="secondary" onClick={() => void act(tip)}>
            {inSheet}
          </Button>
        )}
        {canTurnDown && <TurnDown tip={tip} />}
      </div>
    </div>
  );
}

export const TurnDown = ({ tip: { key, kind }, onPress }: { tip: Tip; onPress?: () => void }) => (
  <Button
    variant="quiet"
    onClick={() => {
      onPress?.();
      void saved('The app will not say it again', dismissTip(key));
    }}
  >
    {verbs[kind].no}
  </Button>
);

/** Does what a tip says, in one tap that can be undone. */
export function useTipAction(): (tip: Tip) => Promise<void> {
  const layout = useLayout();
  const now = usePlotTime();
  const { open } = useSheet();
  return async (tip) => {
    const { kind, spot, buttId, roofId } = tip;
    const thing = (id: string | undefined) => layout?.structures.find((s) => s.id === id);
    const [butt, roof] = [thing(buttId), thing(roofId)];
    if (kind === 'link') {
      if (!roof || !butt || !isButt(butt)) return;
      await saved(`Noted: ${inWords(roof)} fills it`, setRoof(butt, { roofStructureId: roof.id }));
    } else if (kind === 'move') {
      if (butt && spot) await saved(`${butt.name} moved`, moveTo(butt, spot.at));
    } else if (layout && spot) {
      const added = putButt({ ...tip, spot }, layout, now);
      const isAdded = await saved(
        'Water butt added',
        added.then(({ historyId }) => historyId),
      );
      if (isAdded) open({ kind: 'structure', id: (await added).id });
    }
  };
}
