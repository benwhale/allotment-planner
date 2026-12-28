import { useMemo } from 'react';
import { useNavigate } from 'react-router';
import { CropTile } from '@/art';
import { listOf } from '@/domain/reasons';
import { lineKey, wantedTitle, whyWords } from '@/domain/seeds';
import { seedFor } from '@/domain/suggest';
import { Button } from '@/ui/Button';
import { Card, List, ListRow } from '@/ui/Card';
import type { Drafted } from './data';
import { SEEDS, SEEDS_TO_GET } from './paths';

/** Which crops of the plan and the draft the seed box has seed for, and what there is to get. */
export function SeedForDraft({ drafted }: { drafted: Drafted }) {
  const navigate = useNavigate();
  const { draft, input, taskStates } = drafted;
  const { packets, frost, today, records, season } = input;
  const { crop: crops, beds, plantings } = records;
  const { fromBox, toGet } = useMemo(
    () => seedFor(draft, season, { packets, taskStates, crops, beds, plantings, frost, today }),
    [draft, season, packets, taskStates, crops, beds, plantings, frost, today],
  );
  // Without a box there is nothing to say of each crop but that it is not there.
  if (packets.length === 0) {
    return (
      <Card title={`Seed for ${season}`}>
        <p>Note the seed you have, and a draft uses that first and lists what to get.</p>
        <Button variant="secondary" className="mt-3 self-start" onClick={() => navigate(SEEDS)}>
          Open your seeds
        </Button>
      </Card>
    );
  }
  if (fromBox.length + toGet.length === 0) return null;
  const names = fromBox.map(({ name }) => name);
  return (
    <Card title={`Seed for ${season}`}>
      {names.length > 0 && <p>You have what you need for {listOf(names, 'and')}.</p>}
      {toGet.length > 0 ? (
        <>
          <p className="mt-2 font-semibold">To get</p>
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
          <Button block variant="secondary" className="mt-3" onClick={() => navigate(SEEDS_TO_GET)}>
            Open your shopping list
          </Button>
        </>
      ) : (
        <p className="mt-2">There is nothing to get.</p>
      )}
    </Card>
  );
}
