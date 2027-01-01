import { Sprout } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Screen, useToday } from '@/app/shell';
import { useLayout } from '@/db';
import { useRotations } from '@/services/rotation';
import { Button } from '@/ui/Button';
import { List, ListRow } from '@/ui/Card';
import { Dialog } from '@/ui/Dialog';
import { EmptyState, Loading } from '@/ui/EmptyState';
import { SegmentedControl } from '@/ui/SegmentedControl';
import { type BedPast, type Blank, blankAfter, blanksOf, pastOf } from './all-beds';
import { cropWords } from './crop-words';
import { PastCrops } from './PastCrops';

/** What grew where before the app: every bed that rotates, with its last three seasons. */
export function BeforeScreen() {
  const today = useToday();
  const layout = useLayout();
  const rotations = useRotations();
  const past = useMemo(
    () => layout && rotations && pastOf({ ...layout, rotations, today }),
    [layout, rotations, today],
  );
  return (
    <Screen title="What grew before" back="/plan/rotation" wide>
      {past ? <AllBeds past={past} /> : <Loading />}
    </Screen>
  );
}

function AllBeds({ past }: { past: readonly BedPast[] }) {
  const [asked, setAsked] = useState<Blank | null>(null);
  const blanks = blanksOf(past);
  const all = past.reduce((sum, { seasons }) => sum + seasons.length, 0);
  const [first] = blanks;
  if (past.length === 0) {
    return (
      <EmptyState icon={Sprout} title="No beds to rotate yet">
        A rotation needs beds for crops that change from year to year.
      </EmptyState>
    );
  }
  return (
    <div className="flex flex-col gap-5">
      <p className="max-w-2xl">
        {first
          ? `${all - blanks.length} of ${all} seasons are written down. The rotation advice gets surer with each one you add. Leave out what you can’t remember.`
          : `All ${all} seasons are written down, so the rotation advice has what it needs.`}
      </p>
      {first && (
        <Button className="w-full max-w-2xl" onClick={() => setAsked(first)}>
          Fill in the blanks
        </Button>
      )}
      <List label="Beds" isLong>
        {past.map(({ bed, ctx, seasons }) => (
          <ListRow
            key={bed.id}
            title={bed.name}
            detail={seasons.map(({ year, crops }) => (
              <span key={year} className="block">
                {year}: {crops.length > 0 ? cropWords(crops, ctx) : 'nothing written down'}
              </span>
            ))}
            onSelect={() => {
              const blank = blanks.find(({ bedId }) => bedId === bed.id);
              const [latest] = seasons;
              if (blank ?? latest) {
                setAsked({ bedId: bed.id, year: blank?.year ?? latest?.year ?? 0 });
              }
            }}
          />
        ))}
      </List>
      <Ask past={past} asked={asked} onAsk={setAsked} />
    </div>
  );
}

/** One bed in one season, with a button to the next one that is blank. */
function Ask({
  past,
  asked,
  onAsk,
}: {
  past: readonly BedPast[];
  asked: Blank | null;
  onAsk: (next: Blank | null) => void;
}) {
  // It keeps what it was about while it goes away.
  const [last, setLast] = useState(asked);
  if (asked && asked !== last) setLast(asked);
  const [turns, setTurns] = useState(0);
  const content = useRef<HTMLDivElement>(null);
  const about = past.find(({ bed }) => bed.id === last?.bedId);

  // The next question starts at its top, and a screen reader hears whose it is. A choice of the year
  // keeps the focus, for the arrow keys.
  useEffect(() => {
    if (turns === 0) return;
    const dialog = content.current?.closest<HTMLElement>('[role=dialog]');
    dialog?.scrollTo({ top: 0 });
    dialog?.focus({ preventScroll: true });
  }, [turns]);

  if (!last || !about) return null;
  const { bed, ctx, seasons } = about;
  const grew = seasons.find(({ year }) => year === last.year)?.crops ?? [];
  const next = blankAfter(past, last);
  const nextBed = past.find((one) => one.bed.id === next?.bedId)?.bed;
  return (
    <Dialog
      open={asked !== null}
      onClose={() => onAsk(null)}
      title={`What grew in ${bed.name}?`}
      actions={
        next && (
          <Button
            onClick={() => {
              onAsk(next);
              setTurns(turns + 1);
            }}
          >
            {nextBed && nextBed.id !== bed.id
              ? `Next: ${nextBed.name}, ${next.year}`
              : `Next: ${next.year}`}
          </Button>
        )
      }
    >
      <div ref={content} className="flex flex-col gap-5">
        <SegmentedControl
          label="Year"
          value={String(last.year)}
          options={seasons.map(({ year }) => ({ value: String(year), label: String(year) }))}
          onChange={(year) => onAsk({ bedId: bed.id, year: Number(year) })}
        />
        <PastCrops
          key={`${bed.id} ${last.year}`}
          bed={bed}
          season={last.year}
          grew={grew}
          ctx={ctx}
        />
      </div>
    </Dialog>
  );
}
