/** Which way round the plot is drawn. A wide plot on a tall screen is far larger on its side. */
import type { MapTurn } from './types';
import { type Frame, fitCamera } from './view';

/** North up is what people expect of a plan, so the plot is only turned to gain at least this much. */
const WORTH_TURNING = 1.15;

/** The turn that shows the whole plot larger, or the one it has when that makes little difference. */
export function roomiestTurn(frame: Frame): MapTurn {
  const other: MapTurn = frame.turn === 90 || frame.turn === 270 ? 0 : 90;
  const zoom = (turn: MapTurn) => fitCamera({ ...frame, turn }).zoom;
  return zoom(other) >= zoom(frame.turn) * WORTH_TURNING ? other : frame.turn;
}

/** A quarter further round, clockwise. */
export const nextTurn = (turn: MapTurn): MapTurn => ((turn + 90) % 360) as MapTurn;
