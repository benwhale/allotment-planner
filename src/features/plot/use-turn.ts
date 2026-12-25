import { useLayoutEffect } from 'react';
import {
  homeFrame,
  type MapStoreState,
  type MapTurn,
  roomiestTurn,
  turnBy,
  useMapStore,
} from '@/map';
import { keep, readKept } from './kept';

const TURN = 'map-turn';

/** The way round that was chosen here, if it is not the one the map would take by itself. */
const chosenTurn = (): MapTurn | null =>
  ([0, 90, 180, 270] as const).find((turn) => String(turn) === readKept(TURN)) ?? null;

/**
 * The room that the plot is laid out in. What a tool puts over the map comes and goes with the tool,
 * so it counts only where it leaves no more than a low strip, as it can on a small phone. On its
 * side a wide plot would be tiny there.
 */
function roomOf(s: MapStoreState) {
  const frame = homeFrame(s);
  const { viewport, insets } = frame;
  const isLow = viewport.height - insets.top - insets.bottom < viewport.width * 0.75;
  const { top = 0, right = 0, bottom = 0, left = 0 } = s.homeInsetsByOwner.controls ?? {};
  return { frame: isLow ? frame : { ...frame, insets: { top, right, bottom, left } }, isLow };
}

/**
 * What the way round is worked out for: the width of the screen, which changes when a phone is held
 * the other way, and the size of the plot. A little more or less height is no reason to turn: the
 * bars of a browser and the key of a layer come and go, and the plot would have to be read afresh
 * each time. Only little height does count. A phone that is being turned can have its new width
 * before its new height.
 */
function laidBy(s: MapStoreState): string {
  const { frame, isLow } = roomOf(s);
  const screen = `${frame.viewport.width} px${isLow ? ' and low' : ''}`;
  return `${screen}, ${s.plot.widthCm} × ${s.plot.heightCm} cm`;
}

/**
 * Lays the plot the way round that fills the screen, when the map first opens and when the phone is
 * held the other way, unless someone has turned it with the north point. Never while it is edited.
 */
export function useTurnThatFits(): void {
  const isReady = useMapStore((s) => s.viewport.width > 0 && s.mode === 'view');
  const by = useMapStore(laidBy);
  useLayoutEffect(() => {
    const s = useMapStore.getState();
    if (!isReady || s.laid?.by === by) return;
    const own = roomiestTurn(roomOf(s).frame);
    useMapStore.setState({ laid: { by, turn: own } });
    const turn = chosenTurn() ?? own;
    if (turn !== s.turn) s.setTurn(turn);
  }, [isReady, by]);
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
