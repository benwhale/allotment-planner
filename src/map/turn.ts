/** Which way round the plot is drawn. A wide plot on a tall screen is far larger on its side. */
import type { MapTurn } from './types';
import { type Frame, fitCamera } from './view';

/** North up is what people expect of a plan, so the plot is only turned to gain at least this much. */
const WORTH_TURNING = 1.15;

/** On its side when that shows the whole plot larger, and otherwise north up. How it lies now has no say. */
export function roomiestTurn(frame: Omit<Frame, 'turn'>): MapTurn {
  const zoom = (turn: MapTurn) => fitCamera({ ...frame, turn }).zoom;
  return zoom(90) >= zoom(0) * WORTH_TURNING ? 90 : 0;
}

/** So many quarters further round, clockwise. */
export const turnBy = (turn: MapTurn, quarters: number): MapTurn =>
  ((((turn + quarters * 90) % 360) + 360) % 360) as MapTurn;
