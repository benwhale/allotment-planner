import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { Screen, useToday } from '@/app/shell';
import { Glyph, stageToDraw } from '@/art';
import { monthOf, yearOf } from '@/domain/dates';
import { capital, MONTH_NAMES, plural } from '@/domain/reasons';
import { cropNoun } from '@/domain/schedule';
import { Button } from '@/ui/Button';
import { Card, List, ListRow } from '@/ui/Card';
import { Dialog } from '@/ui/Dialog';
import { EmptyState, Loading } from '@/ui/EmptyState';
import { JournalIcon } from '@/ui/icons';
import { SegmentedControl } from '@/ui/SegmentedControl';
import { StepBetween } from '@/ui/StepBetween';
import { EntryList } from './components/EntryList';
import { LOG_KINDS, LOGS, type LogKind } from './components/LogChoice';
import { PlaceField } from './components/parts';
import { useJournal } from './data';
import { harvestTotals, harvestYears, totalWords } from './model/amounts';
import { type Entry, entriesOf, isAt, type JournalRecords, type Place } from './model/entries';

const FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'harvest', label: 'Harvests' },
  { value: 'problem', label: 'Problems' },
  { value: 'note', label: 'Notes' },
] as const;
type Filter = (typeof FILTERS)[number]['value'];

/** So many at first. A plot has hundreds of these after a few years. */
const PAGE = 40;

/** What happened on the plot, and what it gave. */
export function JournalScreen() {
  const today = useToday();
  const journal = useJournal();
  const [kind, setKind] = useState<LogKind | null>(null);
  return (
    <Screen title="Journal">
      {journal ? (
        <>
          <div className="grid grid-cols-3 gap-3">
            {LOG_KINDS.map((one) => (
              <Button
                key={one}
                variant="secondary"
                tall
                icon={LOGS[one].icon}
                onClick={() => setKind(one)}
              >
                {LOGS[one].label}
              </Button>
            ))}
          </div>
          <Harvests journal={journal} today={today} />
          <Story journal={journal} today={today} />
          {kind && (
            <LogDialog kind={kind} journal={journal} today={today} onClose={() => setKind(null)} />
          )}
        </>
      ) : (
        <Loading label="Opening the journal" />
      )}
    </Screen>
  );
}

interface Reading {
  journal: JournalRecords;
  today: string;
}

function LogDialog({
  kind,
  journal,
  today,
  onClose,
}: Reading & { kind: LogKind; onClose: () => void }) {
  const { Form, title } = LOGS[kind];
  return (
    <Dialog open onClose={onClose} title={title}>
      <Form journal={journal} today={today} onDone={onClose} />
    </Dialog>
  );
}

/** What each crop gave in a year. */
function Harvests({ journal, today }: Reading) {
  const thisYear = yearOf(today);
  const years = harvestYears(journal.harvests, thisYear);
  const [chosen, setChosen] = useState<number>();
  // In winter the year that has just ended says more than one that has only begun.
  const withSome = years.find((y) => harvestTotals(journal.harvests, y, journal).length > 0);
  const year = chosen ?? withSome ?? thisYear;
  const totals = harvestTotals(journal.harvests, year, journal);
  if (withSome === undefined) return null;
  const [first, last] = [years.at(-1) ?? thisYear, years[0] ?? thisYear];
  const next = (by: number) => {
    const to = year + by;
    return to >= first && to <= last ? () => setChosen(to) : undefined;
  };
  return (
    <Card
      title={first < last ? 'Harvest' : `Harvest in ${year}`}
      aside={
        first < last && (
          <StepBetween
            label="Year"
            less={{ label: 'The year before', onPress: next(-1) }}
            more={{ label: 'The year after', onPress: next(1) }}
          >
            {year}
          </StepBetween>
        )
      }
    >
      {totals.length > 0 ? (
        <List label={`Harvest in ${year}`}>
          {totals.map(({ crop, times, amount }) => (
            <ListRow
              key={crop.id}
              picture={
                <Glyph
                  glyph={crop.glyph}
                  accent={crop.colour}
                  stage={stageToDraw(crop, 4)}
                  size={48}
                />
              }
              title={capital(cropNoun(crop))}
              detail={`${capital(totalWords(amount))}, in ${plural(times, 'picking')}`}
            />
          ))}
        </List>
      ) : (
        <p>Nothing was picked in {year}.</p>
      )}
    </Card>
  );
}

/** Everything in order, the latest first: of the whole plot, or of one bed or tree. */
function Story({ journal, today }: Reading) {
  const [params, setParams] = useSearchParams();
  const [bedId, treeId] = [params.get('bed'), params.get('tree')];
  const place: Place | null = bedId ? { bedId } : treeId ? { treeId } : null;
  const [filter, setFilter] = useState<Filter>('all');
  const [shown, setShown] = useState(PAGE);
  const all = useMemo(() => entriesOf(journal), [journal]);
  if (all.length === 0) {
    return (
      <EmptyState icon={JournalIcon} title="Nothing written yet">
        Harvests, problems, notes and photos gather here, with what was sown and done to the soil.
      </EmptyState>
    );
  }
  const found = all.filter(
    (entry) => (filter === 'all' || entry.kind === filter) && (!place || isAt(entry, place)),
  );
  const months = byMonth(found.slice(0, shown));
  return (
    <>
      <Card title="What happened">
        <div className="flex flex-col gap-4">
          <SegmentedControl
            label="What to show"
            value={filter}
            options={FILTERS}
            onChange={setFilter}
          />
          <PlaceField
            value={place}
            anywhere="The whole plot"
            journal={journal}
            onChange={(next) =>
              setParams(
                !next ? {} : 'bedId' in next ? { bed: next.bedId } : { tree: next.treeId },
                { replace: true },
              )
            }
          />
          {found.length === 0 && <p>Nothing of that kind is written down here.</p>}
        </div>
      </Card>
      {months.map(({ month, entries }) => (
        <Card key={month} title={month}>
          <EntryList entries={entries} journal={journal} today={today} label={month} />
        </Card>
      ))}
      {found.length > shown && (
        <Button variant="secondary" onClick={() => setShown(shown + PAGE)}>
          Show earlier
        </Button>
      )}
    </>
  );
}

function byMonth(entries: readonly Entry[]): { month: string; entries: Entry[] }[] {
  const months: { month: string; entries: Entry[] }[] = [];
  for (const entry of entries) {
    const month = `${MONTH_NAMES[monthOf(entry.date) - 1]} ${yearOf(entry.date)}`;
    const last = months.at(-1);
    if (last?.month === month) last.entries.push(entry);
    else months.push({ month, entries: [entry] });
  }
  return months;
}
