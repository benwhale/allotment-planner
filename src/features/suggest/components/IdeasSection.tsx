import { useCallback } from 'react';
import { useNavigate } from 'react-router';
import type { SheetProps } from '@/app/extensions';
import { treesIn } from '@/domain/influences';
import { type Standing, type SuggestInput, suggestForBed } from '@/domain/suggest';
import { Button } from '@/ui/Button';
import { Loading } from '@/ui/EmptyState';
import { More } from '@/ui/More';
import { useAnswer, useSuggestInput } from '../data';
import { draftWords, gapWords } from '../model/words';
import { pathToDraft } from '../paths';
import { Suggestions } from './Suggestions';

/** As many as fit on the screen of a phone. The rest is a tap away. */
const AT_FIRST = 3;

/** The crops for one bed, the best first: for now, or for when it has ground free. */
export function IdeasSection({ target }: SheetProps) {
  const asked = useSuggestInput();
  const find = useCallback(
    (input: SuggestInput) => ({ found: suggestForBed(target.id, input.today, input) }),
    [target.id],
  );
  const answer = useAnswer(asked?.input, find);
  if (!asked || !answer) return <Loading />;
  const { input, names } = asked;
  const { today, records } = input;
  const { found } = answer;
  const inDraft = <InDraft standing={input.drafted?.get(target.id) ?? []} />;
  if (!found) {
    const bed = records.beds.find(({ id }) => id === target.id);
    const isForTrees = bed !== undefined && treesIn(bed, records.trees).length > 0;
    return (
      <div className="flex flex-col gap-3">
        {inDraft}
        <p>
          {isForTrees
            ? 'This bed is left to the trees that stand in it.'
            : 'No part of this bed is free for three weeks or more in the year ahead.'}
        </p>
      </div>
    );
  }
  const { gap, suggestions } = found;
  const listed = (some: typeof suggestions, label: string) => (
    <Suggestions label={label} all={some} names={names} today={today} />
  );
  return (
    <div className="flex flex-col gap-3">
      {inDraft}
      <p>{gapWords(gap, records.crop, today)}</p>
      {suggestions.length === 0 ? (
        <p>Nothing in the library fits in that time.</p>
      ) : (
        <>
          {listed(suggestions.slice(0, AT_FIRST), 'What could go here')}
          {suggestions.length > AT_FIRST && (
            <More label={`Show ${suggestions.length - AT_FIRST} more`}>
              {listed(suggestions.slice(AT_FIRST), 'More that could go here')}
            </More>
          )}
        </>
      )}
    </div>
  );
}

/** What a draft that is not used yet has for the bed, because the suggestions leave room for that. */
function InDraft({ standing }: { standing: readonly Standing[] }) {
  const navigate = useNavigate();
  const [first] = standing;
  const words = draftWords(standing);
  if (!first || !words) return null;
  return (
    <div className="flex flex-col items-start">
      <p>{words}</p>
      <Button
        variant="quiet"
        className="-ml-4"
        onClick={() => navigate(pathToDraft(first.row.seasonYear))}
      >
        See the draft
      </Button>
    </div>
  );
}
