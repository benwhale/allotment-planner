import { Plus } from 'lucide-react';
import { useMemo } from 'react';
import { useSaving } from '@/app/shell';
import { CropTile } from '@/art';
import { cropCount, cropNoun } from '@/domain/schedule';
import { type HelperIdea, helperIdeas } from '@/domain/suggest';
import { Button } from '@/ui/Button';
import { Card, List, ListRow } from '@/ui/Card';
import { More } from '@/ui/More';
import type { Drafted } from './data';
import { tweaksOf } from './tweaks';

/** More than these wait behind a button. */
const MOST = 3;

/** The page and the sheet of a bed ask the same, and a draft is a new one whenever anything changes. */
const known = new WeakMap<Drafted['draft'], readonly HelperIdea[]>();

/** They come with the page and not after it, so that nothing moves under a finger. */
function useIdeas({ input, draft }: Drafted, bedId?: string): readonly HelperIdea[] {
  const all = useMemo(() => {
    const found = known.get(draft) ?? helperIdeas(input, draft);
    known.set(draft, found);
    return found;
  }, [input, draft]);
  return bedId ? all.filter(({ bed }) => bed.id === bedId) : all;
}

function Rows({
  ideas,
  drafted,
  isInBed = false,
}: {
  ideas: readonly HelperIdea[];
  drafted: Drafted;
  isInBed?: boolean;
}) {
  const [isSaving, saveOnce, letAgain] = useSaving();
  return (
    <List label="Good companions">
      {ideas.map((idea) => {
        const { key, crop, host, bed, plants, why } = idea;
        const where = isInBed ? '' : ` in ${bed.name}`;
        const some = cropCount(crop, plants);
        return (
          <ListRow
            key={key}
            picture={<CropTile crop={crop} />}
            title={some}
            detail={`Among the ${cropNoun(host)}${where}. ${why}`}
            action={
              <Button
                variant="secondary"
                disabled={isSaving}
                aria-label={`Add to ${bed.name}: ${some}`}
                onClick={() => saveOnce(() => tweaksOf(drafted).addHelper(idea).finally(letAgain))}
              >
                <Plus aria-hidden className="size-4" />
                Add
              </Button>
            }
          />
        );
      })}
    </List>
  );
}

/** A few flowers that would do a crop of the season good. Nothing where there are none. */
export function HelpersCard({ drafted }: { drafted: Drafted }) {
  const ideas = useIdeas(drafted);
  if (ideas.length === 0) return null;
  const more = ideas.slice(MOST);
  return (
    <Card title="Good companions">
      <Rows ideas={ideas.slice(0, MOST)} drafted={drafted} />
      {more.length > 0 && (
        <More label={`Show ${more.length} more`}>
          <Rows ideas={more} drafted={drafted} />
        </More>
      )}
    </Card>
  );
}

/** The same for one bed. */
export function Helpers({ drafted, bedId }: { drafted: Drafted; bedId: string }) {
  const ideas = useIdeas(drafted, bedId);
  if (ideas.length === 0) return null;
  return (
    <section className="flex flex-col gap-1">
      <h3 className="font-semibold">Good companions</h3>
      <Rows ideas={ideas} drafted={drafted} isInBed />
    </section>
  );
}
