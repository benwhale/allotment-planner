/**
 * Marks out the space of a crop on the map while its form is open: a corner is pulled, or the space
 * is moved. Every other finger moves the map as usual.
 */
import { regionToWorld, rotationOf, toBedLocal, toWorld, type Vec } from '@/domain/geometry';
import type { Rect } from '@/domain/types';
import { shapePath } from '@/map';
import type { MapTool } from '@/map/types';
import { type Corner, cornerOf, corners, gripAt, moved, pulled } from '../model/space';
import { useMarking } from './store';

export const SPACE = 'planting-space';

/** Half of the 48 pixels that a finger needs. */
const REACH_PX = 24;
const HANDLE_PX = 9;

let hold: { grip: Corner | 'move'; from: Vec; space: Rect } | null = null;

export const spaceTool: MapTool = {
  id: SPACE,
  order: 15,
  isActive: ({ toolId }) => toolId === SPACE,
  onPointer({ type, world, dragging }, ctx) {
    const { marking } = useMarking.getState();
    if (!marking) return false;
    const { bed, space, onChange } = marking;
    const at = toBedLocal(bed.shape, world);
    if (type === 'down') {
      const grip = gripAt(space, at, REACH_PX / ctx.zoom());
      hold = grip && { grip, from: at, space };
      return hold !== null;
    }
    if (!hold) return false;
    const { grip, from } = hold;
    if (type === 'cancel') onChange(hold.space);
    else if (dragging) {
      const by = { x: at.x - from.x, y: at.y - from.y };
      // From where the corner was, because a finger never takes hold of it in the very middle.
      const corner = grip === 'move' ? null : cornerOf(hold.space, grip);
      const next =
        grip === 'move' || !corner
          ? moved(hold.space, by, bed)
          : pulled(hold.space, grip, { x: corner.x + by.x, y: corner.y + by.y }, bed);
      // Where the bed ends, it stays as it last was.
      const isNew =
        next && (['x', 'y', 'w', 'h'] as const).some((side) => next[side] !== space[side]);
      if (isNew) onChange(next);
    }
    if (type !== 'move') hold = null;
    return true;
  },
  // A tap on the bed is not to close the form. One on another bed opens that, as always.
  onTap({ world }) {
    const { marking } = useMarking.getState();
    if (!marking) return false;
    const { x, y } = toBedLocal(marking.bed.shape, world);
    const { space } = marking;
    return x >= space.x && x <= space.x + space.w && y >= space.y && y <= space.y + space.h;
  },
  WorldOverlay: Handles,
};

/** Round, to tell them from the square corners of what is selected. */
function Handles({ zoom }: { zoom: number }) {
  const marking = useMarking((s) => s.marking);
  if (!marking) return null;
  const { space, bed } = marking;
  return (
    <g data-testid="planting-space">
      <path
        d={shapePath(regionToWorld(bed.shape, space))}
        fill="none"
        stroke="var(--map-selection)"
        strokeWidth={2 / zoom}
      />
      {corners.map((corner) => {
        const { x, y } = toWorld(bed.shape, cornerOf(space, corner));
        return (
          <g
            key={corner}
            data-corner={corner}
            transform={`translate(${x} ${y}) rotate(${rotationOf(bed.shape)}) scale(${1 / zoom})`}
          >
            <circle
              r={HANDLE_PX}
              fill="var(--map-plate)"
              stroke="var(--map-selection)"
              strokeWidth={3}
            />
          </g>
        );
      })}
    </g>
  );
}
