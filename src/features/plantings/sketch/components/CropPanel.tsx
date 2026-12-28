import { StandingPanel } from '@/app/shell';
import { Button } from '@/ui/Button';
import { plural } from '@/ui/format';
import { TileGrid } from '@/ui/Tile';
import { show } from '../store';
import { InHand, type StripProps, useWaiting, WaitingTile } from './CropStrip';

/**
 * The crops that have no bed yet, down the side of the plot on a computer, which leaves the plot all
 * the height there is. It does what the strip at the foot does on a phone.
 */
export function CropPanel({ strip, waiting, hand, hands, season, hasPlans }: StripProps) {
  const crops = useWaiting(waiting);
  const isElsewhere = hand && !crops.some(({ held }) => held.id === hand.held.id);
  return (
    <StandingPanel
      title="No bed yet"
      subtitle={
        crops.length > 0 ? `${plural(crops.length, 'crop')}. Drag one onto a bed.` : undefined
      }
      foot={
        <Button block variant="secondary" onClick={() => show({ what: 'crops' })}>
          Add crops
        </Button>
      }
    >
      <section ref={strip} aria-label="Crops without a bed" className="flex flex-col gap-4">
        {isElsewhere && <InHand hand={hand} />}
        {crops.length > 0 ? (
          <TileGrid label="No bed yet">
            {crops.map((one) => (
              <WaitingTile
                key={`${one.held.kind} ${one.held.id}`}
                {...one}
                isInHand={hand?.held.id === one.held.id}
                hands={hands}
                isBeside
              />
            ))}
          </TileGrid>
        ) : (
          !isElsewhere && (
            <p>
              {hasPlans
                ? `Everything on your list for ${season} has a bed. Drag a crop to another bed to move it, or drag it here to take it out.`
                : `Your list for ${season} is empty. Add what you want to grow.`}
            </p>
          )
        )}
      </section>
    </StandingPanel>
  );
}
