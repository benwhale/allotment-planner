import { CropTile } from '@/art';
import type { Hand } from '../hand';
import { useSketch } from '../store';

/** The crop on its way. Its middle is where it lands. */
export function Ghost({ hand }: { hand: Hand | null }) {
  const carried = useSketch((s) => s.carried);
  if (!hand || !carried) return null;
  const { x, y } = carried.at;
  return (
    <div
      aria-hidden
      data-testid="carried"
      className="absolute top-0 left-0 border-(length:--stroke) border-ground bg-ink p-0.5"
      style={{ transform: `translate(${x}px, ${y}px) translate(-50%, -50%)` }}
    >
      <CropTile crop={hand.subject.crop} size={44} />
    </div>
  );
}
