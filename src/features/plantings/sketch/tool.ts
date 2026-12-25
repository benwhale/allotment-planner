/** The sketch as a tool of the map: it has every touch on the plot, and gives them to the overlay. */
import type { Vec } from '@/domain/geometry';
import type { MapTool } from '@/map/types';
import { SketchIcon } from '@/ui/icons';
import { SketchOverlay } from './components/SketchOverlay';
import type { Held } from './hand';
import { SKETCH } from './layer';
import { useSketch } from './store';

/** A plan under the finger that went down last, which a drag picks up. */
let grip: { held: Held; from: Vec } | null = null;

export const sketch: MapTool = {
  id: SKETCH,
  order: 20,
  entry: { label: 'Sketch', icon: SketchIcon },
  isActive: ({ toolId }) => toolId === SKETCH,
  onPointer({ type, world, screen, pointerType, dragging }) {
    const { hands } = useSketch.getState();
    if (type === 'down') {
      const held = hands?.planAt(world) ?? null;
      grip = held && { held, from: screen };
      return held !== null;
    }
    if (grip && dragging && type === 'move') {
      hands?.carry(grip.held, grip.from, screen, pointerType);
    } else if (type !== 'move') {
      if (grip && dragging && type === 'up') hands?.drop();
      else if (type === 'cancel') hands?.letGo();
      grip = null;
    }
    return true;
  },
  // Nothing is ever selected here, because that would open the sheet of a bed.
  onTap(tap, ctx) {
    useSketch.getState().hands?.tap(tap, ctx);
    return true;
  },
  onKey: (event) => event.key === 'Escape' && (useSketch.getState().hands?.letGo() ?? false),
  ScreenOverlay: SketchOverlay,
};
