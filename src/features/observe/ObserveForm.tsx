import { NotebookPen } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { saved, useSaving, useToday } from '@/app/shell';
import { addDays } from '@/domain/dates';
import { cropOf, type GrowthStep, growthSteps } from '@/domain/forecast';
import { formatDay, formatRelative, small } from '@/domain/reasons/format';
import type { MilestoneKey, Observation } from '@/domain/types';
import { Button } from '@/ui/Button';
import { List, ListRow } from '@/ui/Card';
import { Chip } from '@/ui/Chip';
import { Dialog } from '@/ui/Dialog';
import { Stepper, TextField } from '@/ui/Fields';
import { More } from '@/ui/More';
import { SegmentedControl } from '@/ui/SegmentedControl';
import { TickBox } from '@/ui/TickBox';
import { ownerOf, titleOf, type Watched } from './data';
import { observe, resight } from './writes';

/** What somebody said this long ago about how it is growing may not be true any more. */
const STILL_SO_DAYS = 14;

/** Everything that can be noted of a crop. The likeliest is one tap: a box to tick for today. */
export function ObserveForm({ one }: { one: Watched }) {
  const today = useToday();
  const [open, setOpen] = useState<GrowthStep | null>(null);
  const steps = growthSteps(one, today);
  const { observations } = one.signs;
  const busy = useRef(new Set<MilestoneKey>());
  // biome-ignore lint/correctness/useExhaustiveDependencies: new observations are what it waits for
  useEffect(() => busy.current.clear(), [observations]);
  const log = async (step: GrowthStep, isSeen: boolean) => {
    // A second tap can come before the first one shows.
    if (busy.current.has(step.key)) return;
    busy.current.add(step.key);
    const label = `${titleOf(one)}: ${small(step.label)}`;
    const said = isSeen ? label : `${label}, taken back`;
    const milestone = { milestone: step.key };
    const known = thisTime(steps, observations);
    const date = isSeen ? today : null;
    if (!(await saved(said, resight(said, ownerOf(one), known, milestone, date)))) {
      busy.current.delete(step.key);
    }
  };
  return (
    <div className="flex flex-col gap-5">
      {steps.length > 0 && (
        <List label={`What to look for: ${titleOf(one)}`}>
          {steps.map((step) => (
            <ListRow
              key={step.key}
              lead={
                <TickBox
                  label={step.seenOn ? step.label : `Seen today: ${small(step.label)}`}
                  checked={step.seenOn !== null}
                  onChange={(is) => void log(step, is)}
                />
              }
              title={step.label}
              detail={detailOf(step, today)}
              onSelect={() => setOpen(step)}
            />
          ))}
        </List>
      )}
      <Vigour one={one} />
      {cropOf(one).observeHeight && <Height one={one} />}
      <Note one={one} />
      {open && (
        <StepDialog
          key={open.key}
          one={one}
          step={open}
          steps={steps}
          onClose={() => setOpen(null)}
        />
      )}
    </div>
  );
}

/** For what stays, only this year's. For the others everything. */
function thisTime(steps: readonly GrowthStep[], all: readonly Observation[]): Observation[] {
  const seen = new Map(steps.map(({ key, seenOn }) => [key, seenOn]));
  return all.filter(({ milestone, date }) => {
    const first = milestone && seen.get(milestone);
    return first ? date >= first : false;
  });
}

function detailOf({ seenOn, isNext, note, due }: GrowthStep, today: string) {
  if (seenOn) return `Seen ${formatDay(seenOn)}.`;
  if (!isNext) return undefined;
  const when =
    due && due.from > today ? `Likely from ${formatDay(due.from)}.` : 'Look for this now.';
  return note ? `${when} ${note}` : when;
}

/** Only these come bit by bit, and how far they are says something. */
const BY_DEGREES: readonly MilestoneKey[] = ['germinated', 'tops-falling', 'dying-back'];

/** The day that something was seen, or that it was looked for and was not there. */
function StepDialog({
  one,
  step,
  steps,
  onClose,
}: {
  one: Watched;
  step: GrowthStep;
  steps: readonly GrowthStep[];
  onClose: () => void;
}) {
  const today = useToday();
  const { observations } = one.signs;
  const before = observations.find((o) => o.milestone === step.key && o.date === step.seenOn);
  const [date, setDate] = useState(step.seenOn ?? today);
  const [extent, setExtent] = useState<Observation['extent']>(before?.extent);
  const [isSaving, saveOnce] = useSaving();
  const isFuture = date > today;
  const label = `${titleOf(one)}: ${small(step.label)}`;
  const onSeen = async () => {
    const sight = { milestone: step.key, extent };
    const known = thisTime(steps, observations);
    if (await saved(label, resight(label, ownerOf(one), known, sight, date))) onClose();
  };
  const onNotYet = async () => {
    const said = `${label}, not yet`;
    const sight = { milestone: step.key, notYet: true };
    if (await saved(said, observe(said, ownerOf(one), sight, date))) onClose();
  };
  return (
    <Dialog
      open
      onClose={onClose}
      title={step.label}
      actions={
        <>
          <Button disabled={isSaving || isFuture} onClick={() => saveOnce(onSeen)}>
            {step.seenOn ? 'Save' : 'Seen it'}
          </Button>
          {!step.seenOn && (
            <Button
              variant="secondary"
              disabled={isSaving || isFuture}
              onClick={() => saveOnce(onNotYet)}
            >
              Looked, and not yet
            </Button>
          )}
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {step.note && <p>{step.note}</p>}
        <TextField
          type="date"
          label="On"
          max={today}
          error={isFuture ? 'That day is still to come.' : undefined}
          value={date}
          onChange={(e) => e.target.value && setDate(e.target.value)}
        />
        {BY_DEGREES.includes(step.key) && (
          <SegmentedControl<NonNullable<Observation['extent']> | ''>
            label="How much of it"
            showLabel
            value={extent ?? ''}
            options={[
              { value: 'some', label: 'Some' },
              { value: 'half', label: 'About half' },
              { value: 'most', label: 'Most' },
            ]}
            onChange={(value) => value && setExtent(value)}
          />
        )}
      </div>
    </Dialog>
  );
}

type VigourWord = NonNullable<Observation['vigour']>;

const VIGOUR: readonly { value: VigourWord; label: string }[] = [
  { value: 'behind', label: 'Behind' },
  { value: 'on-track', label: 'On track' },
  { value: 'ahead', label: 'Ahead' },
];

const latest = <K extends 'vigour' | 'heightCm' | 'notes'>(
  observations: readonly Observation[],
  field: K,
) =>
  observations
    .filter((o) => o[field] !== undefined)
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt)
    .at(-1);

function Vigour({ one }: { one: Watched }) {
  const today = useToday();
  const last = latest(one.signs.observations, 'vigour');
  const isStillSo = last && last.date > addDays(today, -STILL_SO_DAYS);
  return (
    <SegmentedControl<VigourWord | ''>
      label="How is it doing?"
      showLabel
      value={(isStillSo && last.vigour) || ''}
      options={VIGOUR}
      onChange={(vigour) => {
        if (!vigour) return;
        const word = VIGOUR.find(({ value }) => value === vigour)?.label.toLowerCase();
        const said = `${titleOf(one)}: ${word}`;
        void saved(said, observe(said, ownerOf(one), { vigour }, today));
      }}
    />
  );
}

/** What anybody can tell without a rule, on somebody of middling height. */
const HEIGHTS: readonly { cm: number; label: string }[] = [
  { cm: 10, label: 'Ankle' },
  { cm: 50, label: 'Knee' },
  { cm: 100, label: 'Waist' },
  { cm: 130, label: 'Chest' },
  { cm: 180, label: 'Head' },
];

function Height({ one }: { one: Watched }) {
  const today = useToday();
  const last = latest(one.signs.observations, 'heightCm');
  const [cm, setCm] = useState(last?.heightCm ?? 50);
  const [isSaving, saveOnce, letAgain] = useSaving();
  const log = (heightCm: number) =>
    saveOnce(async () => {
      const said = `${titleOf(one)}: about ${heightCm} cm tall`;
      await saved(said, observe(said, ownerOf(one), { heightCm }, today));
      letAgain();
    });
  return (
    <fieldset className="flex min-w-0 flex-col gap-2">
      <legend className="mb-2 font-semibold">How tall is it?</legend>
      {last && (
        <p>
          About {last.heightCm} cm, {formatRelative(last.date, today)}.
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        {HEIGHTS.map(({ cm: height, label }) => (
          <Chip
            key={height}
            aria-label={`${label}, about ${height} cm`}
            disabled={isSaving}
            onClick={() => log(height)}
          >
            {label}
          </Chip>
        ))}
      </div>
      <More label="Say it in centimetres">
        <Stepper label="Height" unit="cm" min={0} max={400} step={10} value={cm} onChange={setCm} />
        <Button variant="secondary" disabled={isSaving} onClick={() => log(cm)}>
          Save the height
        </Button>
      </More>
    </fieldset>
  );
}

function Note({ one }: { one: Watched }) {
  const today = useToday();
  const [draft, setDraft] = useState<string | null>(null);
  const last = latest(one.signs.observations, 'notes');
  const save = async () => {
    const notes = draft?.trim();
    const said = `${titleOf(one)}: note saved`;
    if (notes && (await saved(said, observe(said, ownerOf(one), { notes }, today)))) setDraft(null);
  };
  return (
    <div className="flex flex-col items-start gap-2">
      {last && (
        <p>
          {formatDay(last.date)}: {last.notes}
        </p>
      )}
      <Button variant="quiet" icon={NotebookPen} className="-ml-4" onClick={() => setDraft('')}>
        Note what you see
      </Button>
      <Dialog
        open={draft !== null}
        onClose={() => setDraft(null)}
        title={titleOf(one)}
        actions={
          <Button disabled={!draft?.trim()} onClick={() => void save()}>
            Save
          </Button>
        }
      >
        <TextField label="Note" value={draft ?? ''} onChange={(e) => setDraft(e.target.value)} />
      </Dialog>
    </div>
  );
}
