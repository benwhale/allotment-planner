import { useCallback } from 'react';
import { type BedSuggestion, type SuggestInput, suggestForBed } from '@/domain/suggest';
import { useAnswer, useSuggestInput } from '@/services/suggest';

/** As many as the page of the bed shows at first. */
const MOST = 3;

/** The first of what is suggested for a bed. Undefined while that is worked out. */
export function useBest(bedId: string, isAsked = true): readonly BedSuggestion[] | undefined {
  const asked = useSuggestInput();
  const find = useCallback(
    (input: SuggestInput) => ({
      bedId,
      best: suggestForBed(bedId, input.today, input, MOST)?.suggestions ?? [],
    }),
    [bedId],
  );
  const answer = useAnswer(isAsked ? asked?.input : undefined, find);
  return isAsked && answer?.bedId === bedId ? answer.best : undefined;
}
