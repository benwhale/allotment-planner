import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { saved } from '@/app/shell';
import { useSetting } from '@/db';
import { cropFrom, type PacketBox, packetsFor, startsFrom } from '@/domain/seeds';
import type { Bed, GrowItem } from '@/domain/types';
import { Button } from '@/ui/Button';
import { Stepper, SwitchRow } from '@/ui/Fields';
import { formatSize, plural } from '@/ui/format';
import { SaveBar } from '@/ui/SaveBar';
import { SegmentedControl } from '@/ui/SegmentedControl';
import { adviceFor, type Records } from '../model/advice';
import type { Grown } from '../model/grown';
import { askedOn, type Filled, listedWith, type VarietyChoice } from '../model/known';
import { takenFrom } from '../model/packet';
import {
  type Amount,
  LEAST_DAYS,
  mostTimes,
  type Place,
  type Proposal,
  usualRepeat,
} from '../model/propose';
import { knownFor, proposalFor, type Subject, varietyIn } from '../model/subject';
import { type Own, type When, whenProblem } from '../model/when';
import {
  aboutWords,
  amountWords,
  doneWords,
  fitWords,
  nounsOf,
  proposalWords,
} from '../model/words';
import { previewOf, usePreview } from '../preview';
import { replan, type Saved, type Steps, savePlantings } from '../writes';
import { AdviceList } from './AdviceList';
import { DateChain } from './DateChain';
import { VarietyPicker } from './VarietyPicker';
import { MethodField, WhenFields } from './WhenFields';

/**
 * Everything about a planting, filled in already: a new one, one from the grow list, or a plan that
 * is changed. It opens with the date, which is what people want to settle first. The user changes
 * what they like and saves, and until it is ticked off as done it stays a plan.
 */
export function PlantForm({
  bed,
  subject,
  place,
  records,
  items,
  box,
  onChangeCrop,
  onSaved,
  save: keep = (title, write) => saved(title, write()),
}: {
  bed: Bed;
  subject: Subject;
  place: Place;
  records: Records;
  /** The grow list, for a crop that is on it but was not picked from it. */
  items: readonly GrowItem[];
  /** The seed box, for what there is to start it from. */
  box: PacketBox;
  onChangeCrop: () => void;
  onSaved: () => void;
  /** Where a mode has a way of its own to say what was done and to undo it. */
  save?: (title: string, write: (steps?: Steps) => Saved) => Promise<boolean>;
}) {
  const { crop, item, plan } = subject;
  const { today } = place;
  const unit = useSetting('lengthUnit') ?? 'm';
  // What was known about it before.
  const [opened] = useState<Filled>(() => knownFor(subject, bed, place));
  const planted = plan?.plantings[0]?.row.seedPacketId;
  const packets = useMemo(() => packetsFor(box, crop, planted), [box, crop, planted]);
  /** A packet that is not for the way of growing changes that, and the dates that went with it. */
  const startFrom = (packetId: string | null | undefined, known: Own): Own => {
    const packet = packets.find(({ packet: { id } }) => id === packetId);
    const isOther = packet && known.method && !startsFrom(packet, known.method);
    return isOther ? { ...known, method: undefined, kept: undefined } : known;
  };
  const [choice, setChoice] = useState<VarietyChoice>(() => {
    const { variety } = opened;
    const picked = varietyIn(crop, subject.varietyId);
    const named = variety.name || !picked ? {} : { id: picked.id, name: picked.name };
    return { ...variety, ...named, packetId: subject.packetId ?? variety.packetId };
  });
  const [own, setOwn] = useState<Own>(() => {
    const known = startFrom(subject.packetId, opened.own);
    return subject.method ? { ...known, method: known.method ?? subject.method } : known;
  });
  const change = (part: Own) => setOwn((before) => ({ ...before, ...part }));
  const taken = takenFrom(choice, crop, packets, {
    method: own.method,
    // What grows already is not from what is in the box now. A plan keeps the packet that it has.
    mayPick: !own.started && (!plan || choice.packetId === undefined),
  });
  const { packet } = taken;
  const variety = varietyIn(crop, taken.variety.id);
  const from = useMemo(() => (packet ? cropFrom(packet) : crop), [packet, crop]);

  const proposal = useMemo(
    () => proposalFor({ crop, variety }, own, place, from),
    [crop, variety, own, place, from],
  );
  const problem = whenProblem(proposal.wish, today);
  const advice = useMemo(
    // There is no point in advice on a day that has to change.
    () => (problem ? [] : adviceFor(proposal, bed, place, records)),
    [problem, proposal, bed, place, records],
  );

  const showOnMap = usePreview((s) => s.show);
  const replaced = plan?.plantings;
  useEffect(
    () => showOnMap(previewOf(proposal, bed, replaced)),
    [showOnMap, proposal, bed, replaced],
  );
  useEffect(() => () => showOnMap(null), [showOnMap]);

  // It begins with its first question, however far down the list the crop was. A sheet at half the
  // height of the screen has no room for more above it.
  const top = useRef<HTMLElement>(null);
  useEffect(() => {
    top.current?.scrollIntoView({ block: 'start' });
  }, []);

  const [isSaving, setSaving] = useState(false);
  const { sowings, wish, follows } = proposal;
  const [first] = sowings;
  const amount = amountWords(proposal);
  const save = async () => {
    setSaving(true);
    const asked = askedOn({ own, variety: choice }, opened, {
      crop,
      methodId: wish.method.id,
      variety: taken.variety,
    });
    const chosen = { proposal, bed, variety: taken.variety, asked };
    const title = doneWords(proposal, bed, plan);
    const listed = item ?? listedWith(proposal, taken.variety, items, records.plantings, today);
    const write = (steps?: Steps) =>
      plan
        ? replan(plan.plantings, chosen, title, steps)
        : savePlantings(chosen, listed?.id, title, steps);
    if (await keep(title, write)) onSaved();
    else setSaving(false);
  };

  return (
    <div className="flex flex-col gap-4">
      <section className="flex flex-col gap-3">
        <header ref={top} className="flex items-center justify-between gap-3">
          <h3 className="text-heading">{crop.name}</h3>
          {!plan && (
            <Button variant="quiet" className="-mr-4 shrink-0" onClick={onChangeCrop}>
              Change crop
            </Button>
          )}
        </header>
        <WhenFields
          proposal={proposal}
          from={from}
          place={place}
          known={opened.own}
          ways={waysToSay(opened.own, plan)}
          problem={problem}
          onChange={change}
        />
        <p className="text-lead">{proposalWords(proposal, today)}</p>
        {follows && !follows.isHurried && (
          <p>
            They go in after {nounsOf(follows.neighbours)}, which should be out by about{' '}
            {aboutWords(follows.by, today)}.
          </p>
        )}
        <AdviceList advice={advice} />
        <MethodField proposal={proposal} onChange={change} />
        <DateChain proposal={proposal} today={today} />
      </section>

      <Part title="Variety">
        <VarietyPicker
          crop={crop}
          choice={choice}
          taken={taken}
          packets={packets}
          box={box}
          plants={plantsIn(sowings)}
          toStart={wish.started ? undefined : { ...place, method: wish.method }}
          onChange={(next) => {
            setChoice(next);
            if (next.packetId !== choice.packetId) setOwn(startFrom(next.packetId, own));
          }}
        />
      </Part>

      <Part title="How much">
        <AmountFields proposal={proposal} onChange={change} />
        <p className="text-ink-muted">
          {first?.region
            ? `${sowings.length > 1 ? 'Each takes' : 'They take'} ${formatSize(first.region, unit)}. `
            : 'They fill the whole bed. '}
          {first && `${fitWords(first.fit, unit)}.`}
        </p>
      </Part>

      <RepeatFields
        proposal={proposal}
        place={place}
        dropped={plan?.plantings.slice(sowings.length) ?? []}
        onChange={change}
      />

      <SaveBar>
        <Button block disabled={isSaving || Boolean(problem)} onClick={() => void save()}>
          {saveWords(
            sowings.length > 1 ? plural(sowings.length, 'sowing') : amount,
            wish,
            bed,
            plan,
          )}
        </Button>
      </SaveBar>
    </div>
  );
}

type Plan = Subject['plan'];

const isIn = (bed: Bed, plan: NonNullable<Plan>) => plan.bed?.id === bed.id;

/** A plan that is changed can stay as it is, and one that is new can be for what grows already. */
const waysToSay = ({ kept }: Own, plan: Plan): When[] => [
  ...(kept ? (['kept'] as const) : []),
  'best',
  'month',
  'day',
  ...(plan ? [] : (['started'] as const)),
];

/** 'Plan 80 leeks', because that is all it does until they are ticked off as sown. */
function saveWords(what: string, { started }: Proposal['wish'], bed: Bed, plan: Plan): string {
  if (plan) return isIn(bed, plan) ? 'Save the plan' : `Move ${what} here`;
  return `${started ? 'Add' : 'Plan'} ${what}`;
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3 border-t-(length:--stroke) border-rule pt-3">
      <h4 className="font-display text-lead">{title}</h4>
      {children}
    </section>
  );
}

/** How many plants are to come from a packet. What is scattered is not counted. */
const plantsIn = (sowings: Proposal['sowings']): number =>
  sowings.reduce((sum, { fit }) => (fit.pattern === 'scatter' ? sum : sum + fit.count), 0);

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
  dropped,
  onChange,
}: {
  proposal: Proposal;
  place: Place;
  /** Sowings of the plan that are left out by now. */
  dropped: readonly Grown[];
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
            min={LEAST_DAYS}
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
      {dropped.some(({ row }) => row.notes) && (
        <p>A sowing that is left out has a note, which is not kept.</p>
      )}
    </Part>
  );
}

/** No more than this are ever offered, however long the season is. */
const MANY_TIMES = 12;
