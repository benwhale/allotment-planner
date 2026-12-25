import { useToday } from '@/app/shell';
import { companyFor, gainWords, matesOf } from '@/domain/sharing';
import { useForecasts } from '@/services/forecast';
import { Button } from '@/ui/Button';
import { Card, List, ListRow } from '@/ui/Card';
import { companyAdvice } from '../model/advice';
import { type Grown, nameOf, phaseOf } from '../model/grown';
import { statusWords } from '../model/words';
import { AdviceList } from './AdviceList';
import { usePlantingLinks } from './use-planting-links';

/** What shares the ground of a planting now or next. */
export const matesNow = (grown: Grown, all: readonly Grown[]): Grown[] =>
  matesOf(grown, all).filter((g) => phaseOf(g) !== 'past');

/** Those, and what they do for each other. */
export function SameGround({ grown, all }: { grown: Grown; all: readonly Grown[] }) {
  const today = useToday();
  const { openInstead } = usePlantingLinks();
  const forecasts = useForecasts()?.of;
  const mates = matesNow(grown, all);
  const [main] = mates;
  if (!main) return null;
  const company = companyFor(grown, all);
  const gains = company && gainWords(grown.crop, main.crop, company);
  return (
    <Card title="On the same ground">
      <div className="flex flex-col gap-3">
        {gains && <p>{gains}</p>}
        <AdviceList advice={companyAdvice(company)} />
        <List label="What shares its ground">
          {mates.map((mate) => (
            <ListRow
              key={mate.row.id}
              title={nameOf(mate)}
              detail={statusWords(mate, today, forecasts?.get(mate.row.id))}
              onSelect={() => openInstead(mate)}
            />
          ))}
        </List>
        <GrowAmong grown={grown} />
      </div>
    </Card>
  );
}

/** The way to put something else on the ground of a planting. A guest leaves that to its host. */
export function GrowAmong({ grown }: { grown: Grown }) {
  const { growAmong } = usePlantingLinks();
  const { row } = grown;
  if (!row.bedId || row.hostId || phaseOf(grown) === 'past') return null;
  return (
    <Button variant="secondary" className="self-start" onClick={() => growAmong(grown)}>
      Grow something among it
    </Button>
  );
}
