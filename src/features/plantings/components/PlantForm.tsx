import { type ReactNode, useEffect, useMemo, useState } from 'react';
import { saved } from '@/app/shell';
import { useSetting } from '@/db';
import { cropNoun, firstStage } from '@/domain/schedule';
import type { Bed, Crop, CropMethod } from '@/domain/types';
import { Button } from '@/ui/Button';
import { SelectField, Stepper, SwitchRow, TextField } from '@/ui/Fields';
import { formatSize, plural } from '@/ui/format';
import { SegmentedControl } from '@/ui/SegmentedControl';
import { adviceFor, type Records } from '../model/advice';
import {
  type Amount,
  guessStarted,
  mostTimes,
  type Place,
  type Proposal,
  propose,
  startsAs,
  usualRepeat,
  usualWish,
  type Wish,
  wishProblem,
} from '../model/propose';
import { aboutWords, amountWords, fitWords, nounsOf, proposalWords } from '../model/words';
import { previewOf, usePreview } from '../preview';
import { savePlantings, type VarietyChoice } from '../writes';
import { AdviceList } from './AdviceList';
import { DateChain } from './DateChain';
import { SaveBar } from './SaveBar';
import { VarietyPicker } from './VarietyPicker';

/** What the user has set. All else stays as it is proposed. */
type Own = Partial<Omit<Wish, 'method'>> & { method?: CropMethod | undefined };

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
  const [own, setOwn] = useState<Own>({});
  const change = (part: Own) => setOwn((before) => ({ ...before, ...part }));

  const { started } = own;
  const usual = useMemo(
    () => usualWish({ crop, variety }, place, started),
    [crop, variety, place, started],
  );
  const proposal = useMemo(() => {
    const wish = { ...usual, ...own, method: own.method ?? usual.method };
    return propose({ crop, variety }, wish, place);
  }, [crop, variety, usual, own, place]);
  const problem = wishProblem(proposal.wish, today);
  const advice = useMemo(
    // There is no point in advice on a day that has to change.
    () => (problem ? [] : adviceFor(proposal, bed, place, records)),
    [problem, proposal, bed, place, records],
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
          {aboutWords(proposal.follows.by, today)}.
        </p>
      )}
      <AdviceList advice={advice} />

      <Part title="When">
        <WhenFields proposal={proposal} place={place} problem={problem} onChange={change} />
        <DateChain proposal={proposal} today={today} />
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
        <Button block disabled={isSaving || Boolean(problem)} onClick={() => void save()}>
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
  proposal: { crop, variety, wish, sowings },
  place,
  problem,
  onChange,
}: {
  proposal: Proposal;
  place: Place;
  problem: string | undefined;
  onChange: (part: Own) => void;
}) {
  const { today } = place;
  const { method, from, started } = wish;
  const mode: Mode = started ? 'started' : from ? 'from' : 'next';
  const root = firstStage(method);
  const guess = (as?: 'sown' | 'planted') => guessStarted({ crop, variety }, place, as);
  const setMode = (next: Mode) => {
    const first = started ? today : sowings[0]?.plan[root]?.from;
    // What was done in the past says nothing about how to do it next, nor the other way round.
    const anew = next === 'started' || started ? { method: undefined } : {};
    if (next === 'next') onChange({ ...anew, from: undefined, started: undefined });
    if (next === 'from') onChange({ ...anew, from: first ?? today, started: undefined });
    if (next === 'started') {
      onChange({ ...anew, from: undefined, started: guess(), repeat: undefined });
    }
  };
  const setMethod = (id: string) => {
    const next = crop.methods.find((m) => m.id === id);
    if (!next) return;
    const [as = 'planted'] = startsAs(next).filter((a) => a === started?.as);
    onChange({ method: next, ...(started && { started: { ...started, as } }) });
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
      {from && (
        <TextField
          type="date"
          label={root === 'plantOut' ? 'Plant from' : 'Sow from'}
          error={problem}
          min={today}
          value={from}
          onChange={(e) => e.target.value && onChange({ from: e.target.value })}
        />
      )}
      {started && new Set(crop.methods.flatMap(startsAs)).size > 1 && (
        <SegmentedControl
          label="How far it has got"
          value={started.as}
          options={[
            { value: 'sown', label: 'Sown' },
            { value: 'planted', label: 'Planted out' },
          ]}
          onChange={(as) => onChange({ started: guess(as), method: undefined })}
        />
      )}
      {started && (
        <TextField
          type="date"
          label={started.as === 'planted' ? 'Planted on' : 'Sown on'}
          hint={`A guess is fine. It sets when the ${cropNoun(crop)} should be ready.`}
          error={problem}
          max={today}
          value={started.date}
          onChange={(e) =>
            e.target.value && onChange({ started: { ...started, date: e.target.value } })
          }
        />
      )}
      {crop.methods.length > 1 && (
        <SelectField
          label={started ? 'How it was started' : 'How to start it'}
          value={method.id}
          options={crop.methods.map((m) => ({ value: m.id, label: m.label }))}
          onChange={setMethod}
        />
      )}
    </>
  );
}

// ── How much ─────────────────────────────────────────────────────────────────

/** One at a time while there are few, and in bigger steps for a bed full of leeks. */
const stepFrom = (count: number) => (count < 20 ? 1 : count < 60 ? 5 : count < 300 ? 10 : 50);

function AmountFields({
  proposal: { wish, sowings, mostPlants },
  onChange,
}: {
  proposal: Proposal;
  onChange: (part: Own) => void;
}) {
  const fit = sowings[0]?.fit;
  if (!fit) return null;
  const share = 'share' in wish.amount ? String(wish.amount.share) : '';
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
            max={mostPlants}
            step={stepFrom(fit.count)}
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
  onChange: (part: Own) => void;
}) {
  const { crop, wish } = proposal;
  if (crop.perennial || wish.started) return null;
  const usual = usualRepeat(crop);
  const { repeat } = wish;
  const { everyDays, times } = repeat ?? usual;
  const most = mostTimes(proposal, place.frost);
  const set = (part: Partial<typeof usual>) =>
    onChange({ repeat: { everyDays, times: Math.min(times, most), ...part } });
  return (
    <Part title="Again later">
      <SwitchRow
        label="Repeat sowings"
        detail={`Sow the same again every ${everyDays} days, for a steady supply.`}
        checked={repeat !== undefined}
        onChange={(isOn) => onChange({ repeat: isOn ? usual : undefined })}
      />
      {repeat && (
        <>
          {most > 1 && (
            <Stepper
              label="Sowings"
              value={Math.min(times, most)}
              min={2}
              max={most}
              onChange={(n) => set({ times: n })}
            />
          )}
          <Stepper
            label="Days between them"
            value={everyDays}
            min={3}
            max={90}
            onChange={(n) => onChange({ repeat: { times, everyDays: n } })}
          />
          {times >= most && most < MANY_TIMES && (
            <p>
              {most === 1
                ? 'There is time for only one sowing before the season ends.'
                : `There is time for ${most} sowings before the season ends.`}
            </p>
          )}
        </>
      )}
    </Part>
  );
}

/** No more than this are ever offered, however long the season is. */
const MANY_TIMES = 12;
