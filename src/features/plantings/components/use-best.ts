import { useCallback } from 'react';
import { type BedSuggestion, type SuggestInput, suggestForBed } from '@/domain/suggest';
import { useAnswer, useSuggestInput } from '@/services/suggest';

/** As many as the page of the bed shows at first. */
const MOST = 3;
/** Those of one season can be a long way down. */
const ALL = 60;

/** The first of what is suggested for a bed, or of that for one season. Undefined while that is worked out. */
export function useBest(
  bedId: string,
  { isAsked = true, season }: { isAsked?: boolean; season?: number } = {},
): readonly BedSuggestion[] | undefined {
  const asked = useSuggestInput();
  const find = useCallback(
    (input: SuggestInput) => ({
      bedId,
      best: (suggestForBed(bedId, input.today, input, season ? ALL : MOST)?.suggestions ?? [])
        .filter((one) => !season || one.season === season)
        .slice(0, MOST),
    }),
    [bedId, season],
  );
  const answer = useAnswer(isAsked ? asked?.input : undefined, find);
  return isAsked && answer?.bedId === bedId ? answer.best : undefined;
}
