import { saved, useSaving, useSheet } from '@/app/shell';
import { useLayout } from '@/db';
import { inWords, isButt } from '@/domain/water';
import { usePlotTime } from '@/services/weather';
import { Button } from '@/ui/Button';
import type { Tip } from './tips';
import { dismissTip, linkRoof, moveTo, putButt } from './writes';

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
  const [isSaving, saveOnce, letAgain] = useSaving();
  const { inSheet } = verbs[tip.kind];
  const canAct = tip.kind === 'link' || tip.spot !== undefined;
  const doIt = async () => {
    if (!(await act(tip))) letAgain();
  };
  return (
    <div className="flex flex-col items-start gap-2">
      <p className="font-semibold">{tip.title}</p>
      <p>{tip.why}</p>
      <div className="flex flex-wrap gap-x-2">
        {canAct && (
          <Button variant="secondary" disabled={isSaving} onClick={() => saveOnce(doIt)}>
            {inSheet}
          </Button>
        )}
        {canTurnDown && <TurnDown tip={tip} />}
      </div>
    </div>
  );
}

export function TurnDown({ tip: { key, kind }, onPress }: { tip: Tip; onPress?: () => void }) {
  const [isSaving, saveOnce, letAgain] = useSaving();
  const turnDown = async () => {
    if (!(await saved('The app will not say it again', dismissTip(key)))) letAgain();
  };
  return (
    <Button
      variant="quiet"
      disabled={isSaving}
      onClick={() => {
        onPress?.();
        saveOnce(turnDown);
      }}
    >
      {verbs[kind].no}
    </Button>
  );
}

/** Does what a tip says, in one tap that can be undone. Says whether it is done. */
export function useTipAction(): (tip: Tip) => Promise<boolean> {
  const layout = useLayout();
  const now = usePlotTime();
  const { open } = useSheet();
  return async (tip) => {
    const { kind, spot, buttId, roofId } = tip;
    const thing = (id: string | undefined) => layout?.structures.find((s) => s.id === id);
    const [butt, roof] = [thing(buttId), thing(roofId)];
    if (kind === 'link') {
      if (!roof || !butt || !isButt(butt)) return false;
      return saved(`Noted: ${inWords(roof)} fills it`, linkRoof(butt, roof.id));
    }
    if (!spot) return false;
    if (kind === 'move') {
      return butt ? saved(`${butt.name} moved`, moveTo(butt, spot.at)) : false;
    }
    if (!layout) return false;
    const added = putButt({ ...tip, spot }, layout, now);
    const isAdded = await saved(
      'Water butt added',
      added.then(({ historyId }) => historyId),
    );
    if (isAdded) open({ kind: 'structure', id: (await added).id });
    return isAdded;
  };
}
