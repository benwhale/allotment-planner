import { type ReactNode, useEffect, useMemo, useState } from 'react';
import { useSetting } from '@/db';
import { cropNoun, firstStage, isTransplanted } from '@/domain/schedule';
import type { Bed, Crop, ISODate } from '@/domain/types';
import { Button } from '@/ui/Button';
import { SelectField, Stepper, SwitchRow, TextField } from '@/ui/Fields';
import { formatSize, plural } from '@/ui/format';
import { SegmentedControl } from '@/ui/SegmentedControl';
import { adviceFor, type Records } from '../model/advice';
import {
  type Amount,
  mostTimes,
  type Place,
  type Proposal,
  propose,
  usualRepeat,
  usualWish,
  type Wish,
} from '../model/propose';
import { amountWords, dayWords, fitWords, nounsOf, proposalWords } from '../model/words';
import { previewOf, usePreview } from '../preview';
import { savePlantings, type VarietyChoice } from '../writes';
import { AdviceList } from './AdviceList';
import { DateChain } from './DateChain';
import { SaveBar } from './SaveBar';
import { saved } from './use-step';
import { VarietyPicker } from './VarietyPicker';

/** Everything about a new planting, filled in already. The user changes what they like and saves. */
export function PlantForm({
  bed,
  crop,
  varietyId,
  place,
  records,
  onChangeCrop,
  onSaved,
}: {
  bed: Bed;
  crop: Crop;
  varietyId: string | undefined;
  place: Place;
  records: Records;
  onChangeCrop: () => void;
  onSaved: () => void;
}) {
  const { today } = place;
  const unit = useSetting('lengthUnit') ?? 'm';
  const [choice, setChoice] = useState<VarietyChoice>(() => {
    const named = crop.varieties.find((v) => v.id === varietyId);
    return named ? { id: named.id, name: named.name } : {};
  });
  const variety = crop.varieties.find((v) => v.id === choice.id);
  const [own, setOwn] = useState<Partial<Wish>>({});
  const change = (part: Partial<Wish>) => setOwn((before) => ({ ...before, ...part }));

  const usual = useMemo(() => usualWish({ crop, variety }, place), [crop, variety, place]);
  const proposal = useMemo(
    () => propose({ crop, variety }, { ...usual, ...own }, place),
    [crop, variety, usual, own, place],
  );
  const advice = useMemo(
    () => adviceFor(proposal, bed, place, records),
    [proposal, bed, place, records],
  );

  const showOnMap = usePreview((s) => s.show);
  useEffect(() => showOnMap(previewOf(proposal, bed)), [showOnMap, proposal, bed]);
  useEffect(() => () => showOnMap(null), [showOnMap]);

  const [isSaving, setSaving] = useState(false);
  const amount = amountWords(proposal);
  const save = async () => {
    setSaving(true);
    const title = `${capital(amount)} added to ${bed.name}`;
    if (await saved(title, savePlantings(proposal, bed, choice, title))) onSaved();
    else setSaving(false);
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <header className="flex items-center justify-between gap-3">
          <h3 className="text-heading">{crop.name}</h3>
          <Button variant="quiet" className="-mr-4 shrink-0" onClick={onChangeCrop}>
            Change crop
          </Button>
        </header>
        <VarietyPicker crop={crop} choice={choice} onChange={setChoice} />
      </div>
      <p className="text-lead">{proposalWords(proposal, today)}</p>
      {proposal.follows && !proposal.follows.isHurried && (
        <p>
          They go in after {nounsOf(proposal.follows.neighbours)}, which should be out by about{' '}
          {dayWords(proposal.follows.by, today)}.
        </p>
      )}
      <AdviceList advice={advice} />

      <Part title="When">
        <WhenFields proposal={proposal} today={today} onChange={change} />
        <DateChain proposal={proposal} today={today} />
        {crop.methods.length > 1 && (
          <SelectField
            label="How to start it"
            value={proposal.wish.method.id}
            options={crop.methods.map((m) => ({ value: m.id, label: m.label }))}
            onChange={(id) => {
              const method = crop.methods.find((m) => m.id === id);
              if (method) change({ method, started: undefined });
            }}
          />
        )}
      </Part>

      <Part title="How much">
        <AmountFields proposal={proposal} onChange={change} />
        <p className="text-ink-muted">
          {proposal.sowings[0]?.region
            ? `${proposal.sowings.length > 1 ? 'Each takes' : 'They take'} ${formatSize(proposal.sowings[0].region, unit)}. `
            : 'They fill the whole bed. '}
          {proposal.sowings[0] && `${fitWords(proposal.sowings[0].fit, unit)}.`}
        </p>
      </Part>

      <RepeatFields proposal={proposal} place={place} onChange={change} />

      <SaveBar>
        <Button block disabled={isSaving} onClick={() => void save()}>
          Add {proposal.sowings.length > 1 ? plural(proposal.sowings.length, 'sowing') : amount}
        </Button>
      </SaveBar>
    </div>
  );
}

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3 border-t-(length:--stroke) border-rule pt-3">
      <h4 className="font-display text-lead">{title}</h4>
      {children}
    </section>
  );
}

// ── When ─────────────────────────────────────────────────────────────────────

type Mode = 'next' | 'from' | 'started';

function WhenFields({
  proposal: { crop, wish, sowings },
  today,
  onChange,
}: {
  proposal: Proposal;
  today: ISODate;
  onChange: (part: Partial<Wish>) => void;
}) {
  const mode: Mode = wish.started ? 'started' : wish.from ? 'from' : 'next';
  const root = firstStage(wish.method);
  const isSown = root !== 'plantOut';
  const isRaised = isSown && isTransplanted(wish.method);
  const first = sowings[0]?.plan[root]?.from ?? today;
  const setMode = (next: Mode) => {
    if (next === 'next') onChange({ from: undefined, started: undefined });
    if (next === 'from') onChange({ from: first < today ? today : first, started: undefined });
    if (next === 'started') {
      const started = { stage: isRaised ? 'plantOut' : root, date: today };
      onChange({ from: undefined, started, repeat: undefined });
    }
  };
  return (
    <>
      <SegmentedControl
        label="When"
        value={mode}
        options={[
          { value: 'next', label: 'Best time' },
          { value: 'from', label: 'Pick a date' },
          { value: 'started', label: 'Growing now' },
        ]}
        onChange={setMode}
      />
      {wish.from && (
        <TextField
          type="date"
          label={isSown ? 'Sow from' : 'Plant from'}
          value={wish.from}
          onChange={(e) => e.target.value && onChange({ from: e.target.value })}
        />
      )}
      {wish.started && isRaised && (
        <SegmentedControl
          label="How far it has got"
          value={wish.started.stage}
          options={[
            { value: root, label: 'Sown' },
            { value: 'plantOut', label: 'Planted out' },
          ]}
          onChange={(stage) =>
            wish.started && onChange({ started: { stage, date: wish.started.date } })
          }
        />
      )}
      {wish.started && (
        <TextField
          type="date"
          label={wish.started.stage === 'plantOut' ? 'Planted on' : 'Sown on'}
          hint={`A guess is fine. It sets when the ${cropNoun(crop)} should be ready.`}
          max={today}
          value={wish.started.date}
          onChange={(e) => {
            const date = e.target.value;
            if (date && wish.started) onChange({ started: { ...wish.started, date } });
          }}
        />
      )}
    </>
  );
}

// ── How much ─────────────────────────────────────────────────────────────────

function AmountFields({
  proposal: { wish, sowings },
  onChange,
}: {
  proposal: Proposal;
  onChange: (part: Partial<Wish>) => void;
}) {
  const fit = sowings[0]?.fit;
  if (!fit) return null;
  const share = 'share' in wish.amount ? String(wish.amount.share) : '';
  const perRow = Math.max(1, Math.round(fit.positions.length / Math.max(1, fit.rows)));
  const setAmount = (amount: Amount) => onChange({ amount });
  return (
    <>
      <SegmentedControl
        label="How much of the free ground"
        value={share}
        options={[
          { value: '1', label: 'All of it' },
          { value: '0.5', label: 'Half' },
          { value: '0.25', label: 'A quarter' },
        ]}
        onChange={(value) => setAmount({ share: Number(value) })}
      />
      {fit.pattern !== 'scatter' && (
        <>
          <Stepper
            label={sowings.length > 1 ? 'Plants in each sowing' : 'Plants'}
            value={fit.count}
            min={1}
            max={5000}
            step={perRow}
            onChange={(plants) => setAmount({ plants })}
          />
          <SegmentedControl
            label="Set out in"
            value={wish.layout}
            options={[
              { value: 'rows', label: 'Rows' },
              { value: 'block', label: 'A block' },
            ]}
            onChange={(layout) => onChange({ layout })}
          />
          {wish.layout === 'rows' && fit.count > 1 && (
            <SwitchRow
              label="Turn the rows"
              checked={wish.isTurned ?? false}
              onChange={(isTurned) => onChange({ isTurned })}
            />
          )}
        </>
      )}
    </>
  );
}

// ── Again ────────────────────────────────────────────────────────────────────

function RepeatFields({
  proposal,
  place,
  onChange,
}: {
  proposal: Proposal;
  place: Place;
  onChange: (part: Partial<Wish>) => void;
}) {
  const { crop, wish, sowings, stoppedBySeason } = proposal;
  if (crop.perennial || wish.started) return null;
  const { repeat } = wish;
  const usual = usualRepeat(crop);
  return (
    <Part title="Again later">
      <SwitchRow
        label="Repeat sowings"
        detail={`Sow the same again every ${repeat?.everyDays ?? usual.everyDays} days, for a steady supply.`}
        checked={repeat !== undefined}
        onChange={(isOn) => onChange({ repeat: isOn ? usual : undefined })}
      />
      {repeat && (
        <>
          <Stepper
            label="Sowings"
            value={repeat.times}
            min={2}
            max={Math.max(2, mostTimes(proposal, place.frost))}
            onChange={(times) => onChange({ repeat: { ...repeat, times } })}
          />
          <Stepper
            label="Days between them"
            value={repeat.everyDays}
            min={3}
            max={90}
            onChange={(everyDays) => onChange({ repeat: { ...repeat, everyDays } })}
          />
          {stoppedBySeason && (
            <p>
              {sowings.length === 1
                ? 'There is time for only one sowing before the season ends.'
                : `There is time for ${sowings.length} sowings before the season ends.`}
            </p>
          )}
        </>
      )}
    </Part>
  );
}
