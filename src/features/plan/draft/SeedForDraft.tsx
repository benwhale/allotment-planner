import { useMemo } from 'react';
import { useNavigate } from 'react-router';
import { CropTile } from '@/art';
import { listOf } from '@/domain/reasons';
import { lineKey, wantedTitle, whyWords } from '@/domain/seeds';
import { seedFor } from '@/domain/suggest';
import { Button } from '@/ui/Button';
import { Card, List, ListRow } from '@/ui/Card';
import { plural } from '@/ui/format';
import { More } from '@/ui/More';
import type { Drafted } from './data';
import { SEEDS, SEEDS_TO_GET } from './paths';

/** Which crops of the plan and the draft the seed box has seed for, and what there is to get. */
export function SeedForDraft({
  drafted,
  isShort = false,
}: {
  drafted: Drafted;
  isShort?: boolean;
}) {
  const navigate = useNavigate();
  const { draft, input, taskStates } = drafted;
  const { packets, frost, today, records, season } = input;
  const { crop: crops, beds, plantings } = records;
  const { fromBox, toGet } = useMemo(
    () => seedFor(draft, season, { packets, taskStates, crops, beds, plantings, frost, today }),
    [draft, season, packets, taskStates, crops, beds, plantings, frost, today],
  );
  const hasBox = packets.length > 0;
  if (fromBox.length + toGet.length === 0) return null;
  const names = fromBox.map(({ name }) => name);
  return (
    <Card title={`Seed for ${season}`}>
      {!hasBox && (
        <p>
          Your seed box is empty here, so this lists all of it. Add the seed you have, and a draft
          uses that first.
        </p>
      )}
      {names.length > 0 && <p>You have what you need for {listOf(names, 'and')}.</p>}
      {toGet.length > 0 ? (
        <>
          <p className="mt-2 font-semibold">
            {isShort ? `There is seed to get for ${plural(toGet.length, 'crop')}.` : 'To get'}
          </p>
          <More label="Show what to get" isOpen={!isShort}>
            <List label="Seed to get">
              {toGet.map((line) => (
                <ListRow
                  key={lineKey(line)}
                  picture={<CropTile crop={line.crop} />}
                  title={wantedTitle(line)}
                  detail={whyWords(line.reasons, { crops, today })}
                />
              ))}
            </List>
          </More>
          <Button
            block
            variant="secondary"
            className="mt-3"
            onClick={() => navigate(hasBox ? SEEDS_TO_GET : SEEDS)}
          >
            {hasBox ? 'Open your shopping list' : 'Open your seeds'}
          </Button>
        </>
      ) : (
        <p className="mt-2">There is nothing to get.</p>
      )}
    </Card>
  );
}
