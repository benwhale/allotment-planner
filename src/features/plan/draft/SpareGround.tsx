import { Plus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { CropTile } from '@/art';
import { capital, formatAbout, formatPart } from '@/domain/reasons';
import { titleOf } from '@/domain/schedule';
import { type BedSuggestion, type FilledGap, type Gap, PARTS, spareIn } from '@/domain/suggest';
import { BedReasons } from '@/ui/BedReasons';
import { Button } from '@/ui/Button';
import { Card, List, ListRow } from '@/ui/Card';
import type { Drafted } from './data';
import type { Tweaks } from './tweaks';
import { reasonsFor } from './words';

const keyOf = ({ bed, from }: Pick<Gap, 'bed' | 'from'>) => `${bed.id} ${from}`;

/**
 * The ground that the draft leaves, and crops for it that are not on the list. They are worked out
 * when they are asked for, because a phone takes a moment for it.
 */
export function SpareGround({
  spare,
  drafted: { draft, input, names },
  tweaks,
  isSaving,
  again,
}: {
  spare: readonly Gap[];
  drafted: Drafted;
  tweaks: Tweaks;
  isSaving: boolean;
  again: (work: () => Promise<unknown>) => void;
}) {
  const { season, today } = input;
  const [isAsked, setAsked] = useState(false);
  const [found, setFound] = useState<readonly FilledGap[]>();
  useEffect(() => {
    if (!isAsked) return;
    // The page says that it is looking first. After a change the last ideas stay until then.
    const timer = setTimeout(() => setFound(spareIn(input, draft, season)), 50);
    return () => clearTimeout(timer);
  }, [isAsked, input, draft, season]);
  if (spare.length === 0) return null;
  const ideas = new Map(found?.map((gap) => [keyOf(gap), gap.fillers]));
  const seasonNames = { ...names, year: season };
  const row = (one: BedSuggestion, bedName: string) => {
    const { crop, variety, window, reasons, cons, notes, packet } = one;
    const said = reasonsFor({ pros: reasons, cons, notes }, seasonNames, packet ? 1 : 2);
    const goodWords = [...(packet ? ['In your seed box.'] : []), ...said.goodWords];
    const start = `Start it about ${formatAbout(window.from)}.`;
    return (
      <ListRow
        key={one.key}
        picture={<CropTile crop={crop} />}
        title={titleOf(crop, variety?.name)}
        detail={<BedReasons choice={{ ...said, goodWords, roomWords: start }} />}
        action={
          <Button
            variant="secondary"
            disabled={isSaving}
            aria-label={`Add to ${bedName}: ${crop.name}`}
            onClick={() => again(() => tweaks.addTo(one))}
          >
            <Plus aria-hidden className="size-4" />
            Add
          </Button>
        }
      />
    );
  };
  return (
    <Card title="Space left">
      <p>
        {found
          ? 'None of these are on your list. Add puts one on it, and in this draft.'
          : 'The draft leaves some ground free. There may be other crops for it.'}
      </p>
      <ul aria-label="Space left" className="my-3 flex flex-col gap-4">
        {spare.map((gap) => {
          const some = ideas.get(keyOf(gap)) ?? [];
          return (
            <li key={keyOf(gap)}>
              <p className="font-semibold">{gapWords(gap, today)}</p>
              {some.length > 0 && (
                <List label={`For ${gap.bed.name}, ${gapWords(gap, today)}`}>
                  {some.map((one) => row(one, gap.bed.name))}
                </List>
              )}
              {found && some.length === 0 && (
                <p className="text-small">Nothing in the library fits in that time.</p>
              )}
            </li>
          );
        })}
      </ul>
      {!found && (
        <Button block variant="secondary" disabled={isAsked} onClick={() => setAsked(true)}>
          {isAsked ? 'Looking for crops' : 'Suggest crops for it'}
        </Button>
      )}
    </Card>
  );
}

/** 'Half of Bed 4 from about late Jul', 'All of Bed 2 until about late May' */
function gapWords({ bed, share, from, until }: Gap, today: string): string {
  const parts = Math.max(1, Math.min(PARTS, Math.round(share * PARTS)));
  const when = [
    from > today ? `from about ${formatAbout(from)}` : '',
    until ? `until about ${formatAbout(until)}` : '',
  ].filter(Boolean);
  return [capital(formatPart(parts, bed.name)), ...when].join(' ');
}
