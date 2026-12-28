import { useEffect, useLayoutEffect, useState } from 'react';
import { useOpenAction } from '@/app/shell';
import {
  homeFrame,
  type MapStoreState,
  type MapTurn,
  roomiestTurn,
  turnBy,
  useMapStore,
} from '@/map';
import { COMPUTER } from '@/ui/screen';
import { keep, readKept } from './kept';

const TURN = 'map-turn';

/** The way round that was chosen here, if it is not the one the map would take by itself. */
const chosenTurn = (): MapTurn | null =>
  ([0, 90, 180, 270] as const).find((turn) => String(turn) === readKept(TURN)) ?? null;

/**
 * How the phone is held, or whether the window of a computer is taller than it is wide. The map can
 * not say that by itself: what stands above it and below it takes some of its height, and there is
 * more of that at one time than at another.
 */
export const isUpright = (): boolean => window.innerHeight > window.innerWidth;

/**
 * The room that the plot is laid out in. What a tool puts over the map comes and goes with the tool,
 * so it counts only where it leaves no more than a low strip, as it can on a small phone. On its
 * side a wide plot would be tiny there. A computer has the height, and its plot lies the same way round
 * whichever address was opened first.
 */
function roomOf(s: MapStoreState) {
  const frame = homeFrame(s);
  const { viewport, insets } = frame;
  const { controls, ...ofTools } = s.homeInsetsByOwner;
  const isLow =
    !window.matchMedia(COMPUTER).matches &&
    Object.keys(ofTools).length > 0 &&
    viewport.height - insets.top - insets.bottom < viewport.width * 0.75;
  const { top = 0, right = 0, bottom = 0, left = 0 } = controls ?? {};
  return { frame: isLow ? frame : { ...frame, insets: { top, right, bottom, left } }, isLow };
}

/**
 * What the way round is worked out for: how the phone is held, the width of the screen and the size
 * of the plot. A little more or less height is no reason to turn: the bars of a browser and the key
 * of a layer come and go, and the plot would have to be read afresh each time. A phone or a tablet
 * that is being turned can have its new width before its new height, and is asked about twice then.
 */
function laidFor(s: MapStoreState) {
  const { frame, isLow } = roomOf(s);
  const held = isLow ? 'low' : isUpright() ? 'upright' : 'level';
  return {
    screen: `${held}, ${frame.viewport.width} px`,
    plot: `${s.plot.widthCm} × ${s.plot.heightCm} cm`,
  };
}

/** While the plot is edited its size may change under the finger, which is no reason to turn it. */
function isLaid(s: MapStoreState): boolean {
  const { screen, plot } = laidFor(s);
  return s.laid?.screen === screen && (s.laid.plot === plot || s.mode === 'edit');
}

/**
 * Lays the plot the way round that fills the screen, when the map first opens and when the phone is
 * held the other way, unless someone has turned it with the north point.
 *
 * While the plot is edited it waits for a finger that has something on it, for a number that is being
 * typed, and for the choices of an action, such as the copies that Repeat lays out. "Across" and
 * "Down" are as the plot is seen, and must not become the other side of a bed halfway.
 */
export function useTurnThatFits(): void {
  const isTyping = useIsTyping();
  const isChoosing = useOpenAction() !== null;
  const isBusy = isTyping || isChoosing;
  const isDue = useMapStore(
    (s) => s.viewport.width > 0 && !s.isHeld && !isLaid(s) && !(s.mode === 'edit' && isBusy),
  );
  useLayoutEffect(() => {
    if (!isDue) return;
    const s = useMapStore.getState();
    const own = roomiestTurn(roomOf(s).frame);
    useMapStore.setState({ laid: { ...laidFor(s), turn: own } });
    const turn = chosenTurn() ?? own;
    if (turn !== s.turn) s.setTurn(turn);
  }, [isDue]);
}

const hasField = () => document.activeElement?.matches('input, textarea') ?? false;

/**
 * It counts from the moment that a field is entered. A busy phone is late with its timers, and by
 * then it can have been turned: the plot would turn too, and the number that is being typed would
 * swap places with the one beside it, which takes the focus off it. Only a field that is left is
 * asked about a little later, because between two fields neither has the focus.
 */
function useIsTyping(): boolean {
  const [isTyping, setTyping] = useState(hasField);
  useEffect(() => {
    let timer = 0;
    const askLater = () => {
      clearTimeout(timer);
      timer = window.setTimeout(() => setTyping(hasField()));
    };
    const ask = () => {
      if (!hasField()) return askLater();
      clearTimeout(timer);
      setTyping(true);
    };
    document.addEventListener('focusin', ask);
    document.addEventListener('focusout', askLater);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('focusin', ask);
      document.removeEventListener('focusout', askLater);
    };
  }, []);
  return isTyping;
}

/**
 * Turns the map a quarter, clockwise unless told otherwise, and remembers it, until it lies again as
 * it would by itself.
 */
export function turnMap(way: 'left' | 'right' = 'right'): void {
  const s = useMapStore.getState();
  const turn = turnBy(s.turn, way === 'left' ? -1 : 1);
  s.setTurn(turn, true);
  keep(TURN, turn === s.laid?.turn ? null : String(turn));
}
