import { createPortal } from 'react-dom';
import { CropTile } from '@/art';
import { cn } from '@/ui/cn';
import type { Hand } from '../hand';
import { useSketch } from '../store';

/** The crop on its way. Its middle is where it lands. */
export function Ghost({ hand, isBeside }: { hand: Hand | null; isBeside: boolean }) {
  const carried = useSketch((s) => s.carried);
  if (!hand || !carried) return null;
  // The map would cut it off on its way out of a panel beside it, so it is over the page then.
  const map = isBeside
    ? document.querySelector('.map-overlay')?.getBoundingClientRect()
    : undefined;
  const x = carried.at.x + (map?.left ?? 0);
  const y = carried.at.y + (map?.top ?? 0);
  const ghost = (
    <div
      aria-hidden
      data-testid="carried"
      className={cn(
        'pointer-events-none top-0 left-0 border-(length:--stroke) border-ground bg-ink p-0.5',
        isBeside ? 'fixed z-40' : 'absolute',
      )}
      style={{ transform: `translate(${x}px, ${y}px) translate(-50%, -50%)` }}
    >
      <CropTile crop={hand.subject.crop} size={44} />
    </div>
  );
  return isBeside ? createPortal(ghost, document.body) : ghost;
}
