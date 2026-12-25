import { useEffect, useEffectEvent, useState } from 'react';
import { ScreenSheet, usePlotSheet } from '@/app/shell';
import type { Shape } from '@/domain/types';
import { useMapStore } from '@/map';
import { Button } from '@/ui/Button';
import { choosePlace, letterOf, onPlaceTapped, TIP_SHEET, useChosenPlace } from './places';
import { TurnDown, useTipAction, verbs } from './TipBlock';
import type { Tip } from './tips';

/**
 * What to do at a place on the map, with the one reason that matters most. The rest is in the sheet
 * of the roof or the butt. The map stays in sight above it, and shows the place.
 */
export function TipSheet({ tips }: { tips: readonly Tip[] }) {
  const { open, close } = usePlotSheet(TIP_SHEET);
  const act = useTipAction();
  const chosen = useChosenPlace(tips);
  // While the sheet slides away it still says what it said.
  const [shown, setShown] = useState(chosen);
  if (chosen && chosen !== shown) setShown(chosen);
  useInView(chosen?.place);

  const show = useEffectEvent(() => {
    useMapStore.getState().select(null);
    open();
  });
  const leave = useEffectEvent(close);
  useEffect(() => {
    const stop = onPlaceTapped(() => show());
    return () => {
      stop();
      leave(); // or it would be back with the layer
    };
  }, []);

  const at = shown ? tips.indexOf(shown) : -1;
  const next = tips[(at + 1) % tips.length];
  const letter = shown && at >= 0 ? letterOf(shown, tips) : null;
  const title = shown ? `${letter ? `${letter}. ` : ''}${shown.title}` : '';
  return (
    <ScreenSheet open={chosen !== undefined} onClose={close} title={title}>
      {shown && (
        <div className="flex flex-col gap-4">
          <p aria-live="polite">
            <span className="sr-only">{title}. </span>
            {shown.inShort}
          </p>
          <div className="flex flex-wrap gap-x-2">
            {/* It closes first: the tip goes once it is seen to, and another would take its place. */}
            <Button
              onClick={() => {
                close();
                void act(shown);
              }}
            >
              {verbs[shown.kind].onMap}
            </Button>
            <TurnDown key={shown.key} tip={shown} onPress={close} />
            {next && next !== shown && (
              <Button variant="quiet" onClick={() => choosePlace(next.key)}>
                Next tip
              </Button>
            )}
          </div>
        </div>
      )}
    </ScreenSheet>
  );
}

/** Moves the map so that a place can be seen above the sheet, however high that is. */
function useInView(place: Shape | undefined) {
  const insets = useMapStore((s) => s.insets);
  const viewport = useMapStore((s) => s.viewport);
  const turn = useMapStore((s) => s.turn);
  // biome-ignore lint/correctness/useExhaustiveDependencies: again when what covers the map changes
  useEffect(() => {
    if (place) useMapStore.getState().reveal(place);
  }, [place, insets, viewport, turn]);
}
