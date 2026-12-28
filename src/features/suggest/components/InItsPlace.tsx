import { useCallback } from 'react';
import { keptFor } from '@/domain/grow-list/beds';
import { treesIn } from '@/domain/influences';
import { type SuggestInput, suggestForBed } from '@/domain/suggest';
import type { Planting } from '@/domain/types';
import { Card } from '@/ui/Card';
import { Loading } from '@/ui/EmptyState';
import { type Asked, useAnswer, useSuggestInput } from '../data';
import { freePlaceOf } from '../model/place';
import { gapWords } from '../model/words';
import { Suggestions } from './Suggestions';

/** As many as can be weighed up at a glance. The bed has the rest. */
const MOST = 3;

/** For a crop that failed, was cleared or never went in: what could have its ground now. */
export function InItsPlace({ plantingId }: { plantingId: string }) {
  const asked = useSuggestInput();
  const planting = asked?.input.records.plantings.find(({ id }) => id === plantingId);
  const crop = planting && asked?.input.records.crop(planting.cropId);
  if (!asked || !planting?.bedId || !crop) return null;
  const { frost, today } = asked.input;
  const place = freePlaceOf(planting, { crop, frost, today });
  if (!place) return null;
  return (
    <Ideas
      asked={asked}
      bedId={planting.bedId}
      region={planting.region}
      without={place.isUnused ? crop.id : undefined}
    />
  );
}

function Ideas({
  asked: { input, names },
  bedId,
  region,
  without,
}: {
  asked: Asked;
  bedId: string;
  region: Planting['region'];
  /** The crop that was left out. */
  without: string | undefined;
}) {
  const find = useCallback(
    (some: SuggestInput) => {
      const crops = some.crops.filter(({ id }) => id !== without);
      const items = some.items.filter(({ cropId }) => cropId !== without);
      return {
        found: suggestForBed(bedId, some.today, { ...some, crops, items }, MOST, { region }),
      };
    },
    [bedId, region, without],
  );
  const answer = useAnswer(input, find);
  if (!answer) return <Loading />;
  const { found } = answer;
  const { beds, trees } = input.records;
  const bed = beds.find(({ id }) => id === bedId);
  const isKept = bed && (keptFor(bed, trees) !== 'any' || treesIn(bed, trees).length > 0);
  return (
    <Card title="What could go in its place">
      {found ? (
        <div className="flex flex-col gap-3">
          <p>{gapWords(found.gap, input.records.crop, input.today)}</p>
          {found.suggestions.length > 0 ? (
            <Suggestions
              label="What could go in its place"
              all={found.suggestions}
              names={names}
              today={input.today}
            />
          ) : (
            <p>Nothing in the library fits in that time.</p>
          )}
        </div>
      ) : (
        <p>
          {isKept
            ? 'This bed is kept for something else.'
            : 'That ground has no gap of three weeks or more in the year ahead.'}
        </p>
      )}
    </Card>
  );
}
