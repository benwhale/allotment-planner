import { useLayoutEffect } from 'react';
import { localKey } from '@/env';
import {
  homeFrame,
  type MapStoreState,
  type MapTurn,
  nextTurn,
  roomiestTurn,
  useMapStore,
} from '@/map';

/** Kept on the device, because a phone and a desktop suit different ways round. */
const TURN_KEY = localKey('map-turn');

/** The way round that was chosen here, if it is not the one the map would take by itself. */
function chosenTurn(): MapTurn | null {
  try {
    const saved = localStorage.getItem(TURN_KEY);
    return ([0, 90, 180, 270] as const).find((turn) => String(turn) === saved) ?? null;
  } catch {
    return null; // storage can be blocked
  }
}

/** Whether the map is taller than it is wide, when there is no panel beside it. */
export function isHeldUpright(s: MapStoreState): boolean {
  const { width, height } = homeFrame(s).viewport;
  return height > width;
}

/** A keyboard on the screen can make a tall map wide, which is not the phone being turned. */
const isTyping = () =>
  document.activeElement?.matches('textarea, input:not([type=radio], [type=checkbox])') ?? false;

/**
 * Lays the plot the way round that fills the screen, when the map opens and when the phone is held
 * the other way, unless someone has turned it with the north point. Never while it is edited.
 */
export function useTurnThatFits(): void {
  const isReady = useMapStore((s) => s.viewport.width > 0 && s.mode === 'view');
  const isTall = useMapStore(isHeldUpright);
  // biome-ignore lint/correctness/useExhaustiveDependencies: again when the phone is turned
  useLayoutEffect(() => {
    if (!isReady || isTyping()) return;
    const s = useMapStore.getState();
    const turn = chosenTurn() ?? roomiestTurn(homeFrame(s));
    if (turn !== s.turn) s.setTurn(turn);
  }, [isReady, isTall]);
}

/** Turns the map a quarter and remembers it, until it lies again as it would by itself. */
export function turnMap(): void {
  const s = useMapStore.getState();
  const turn = nextTurn(s.turn);
  s.setTurn(turn);
  const isOwnWay = turn === roomiestTurn({ ...homeFrame(s), turn: 0 });
  try {
    if (isOwnWay) localStorage.removeItem(TURN_KEY);
    else localStorage.setItem(TURN_KEY, String(turn));
  } catch {
    // The map is then as it was when the app is next opened.
  }
}
