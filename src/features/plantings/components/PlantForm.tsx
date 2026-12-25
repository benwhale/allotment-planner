import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { saved } from '@/app/shell';
import { useSetting } from '@/db';
import type { Bed, Crop, GrowItem } from '@/domain/types';
import { Button } from '@/ui/Button';
import { Stepper, SwitchRow } from '@/ui/Fields';
import { formatSize, plural } from '@/ui/format';
import { SaveBar } from '@/ui/SaveBar';
import { SegmentedControl } from '@/ui/SegmentedControl';
import { adviceFor, type Records } from '../model/advice';
import type { Grown } from '../model/grown';
import {
  askedOn,
  type Filled,
  listedAs,
  listedFor,
  plannedAs,
  type VarietyChoice,
} from '../model/known';
import {
  type Amount,
  LEAST_DAYS,
  mostTimes,
  type Place,
  type Proposal,
  propose,
  usualRepeat,
  usualWish,
} from '../model/propose';
import { type Own, type When, whenProblem } from '../model/when';
import { aboutWords, amountWords, fitWords, nounsOf, proposalWords } from '../model/words';
import { previewOf, usePreview } from '../preview';
import { replan, savePlantings } from '../writes';
import { AdviceList } from './AdviceList';
import { DateChain } from './DateChain';
import { VarietyPicker } from './VarietyPicker';
import { MethodField, WhenFields } from './WhenFields';

/** What the form starts from. */
export interface Subject {
  crop: Crop;
  /** For a new planting, unless the grow list names another. */
  varietyId?: string | undefined;
  /** What the grow list says about it. */
  item?: GrowItem | undefined;
  /** A planting that is only planned so far, with its repeat sowings, to change or to move. */
  plan?: { plantings: readonly Grown[]; bed: Bed | null } | undefined;
}

/**
 * Everything about a planting, filled in already: a new one, one from the grow list, or a plan that
 * is changed. It opens with the date, which is what people want to settle first. The user changes
 * what they like and saves, and until it is ticked off as done it stays a plan.
 */
export function PlantForm({
  bed,
  subject: { crop, varietyId, item, plan },
  place,
  records,
  items,
  onChangeCrop,
  onSaved,
}: {
  bed: Bed;
  subject: Subject;
  place: Place;
  records: Records;
  /** The grow list, for a crop that is on it but was not picked from it. */
  items: readonly GrowItem[];
  onChangeCrop: () => void;
  onSaved: () => void;
}) {
  const { today } = place;
  const unit = useSetting('lengthUnit') ?? 'm';
  const varietyIn = (id: string | undefined) => crop.varieties.find((v) => v.id === id);
  // What was known about it before.
  const [opened] = useState<Filled>(() => {
    const said = plan?.plantings[0]?.row ?? item;
    const found = varietyIn(said?.varietyId);
    return {
      variety: { id: found?.id, name: found?.name ?? said?.varietyName },
      own: plan
        ? plannedAs(plan.plantings, bed, plan.bed ?? undefined)
        : item
          ? listedAs(item, { crop, variety: found ?? varietyIn(varietyId) }, place)
          : {},
    };
  });
  const [choice, setChoice] = useState<VarietyChoice>(() => {
    const picked = varietyIn(varietyId);
    return opened.variety.name || !picked ? opened.variety : { id: picked.id, name: picked.name };
  });
  const variety = varietyIn(choice.id);
  const [own, setOwn] = useState<Own>(opened.own);
  const change = (part: Own) => setOwn((before) => ({ ...before, ...part }));

  const { start, started, season, method: way } = own;
  const usual = useMemo(
    () => usualWish({ crop, variety }, place, { start, started, season, method: way }),
    [crop, variety, place, start, started, season, way],
  );
  const proposal = useMemo(() => {
    const method = own.method ?? usual.method;
    const wish = { ...usual, ...own, method, isMethodChosen: own.method !== undefined };
    return propose({ crop, variety }, wish, place);
  }, [crop, variety, usual, own, place]);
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
  const listed = () => {
    const { id: varietyId, name: varietyName } = choice;
    const row = first && { ...first, methodId: wish.method.id, varietyId, varietyName };
    return row && listedFor(crop, row, items, records.plantings, today);
  };
  const save = async () => {
    setSaving(true);
    const asked = askedOn({ own, variety: choice }, opened);
    const chosen = { proposal, bed, variety: choice, asked };
    const title = doneWords(proposal, bed, plan);
    const write = plan
      ? replan(plan.plantings, chosen, title)
      : savePlantings(chosen, (item ?? listed())?.id, title);
    if (await saved(title, write)) onSaved();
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
          toStart={wish.started ? undefined : { ...place, method: wish.method }}
          onChange={setChoice}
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

/** '80 leeks planned in Bed 5' */
function doneWords(proposal: Proposal, bed: Bed, plan: Plan): string {
  const amount = capital(amountWords(proposal));
  if (!plan) return `${amount} ${proposal.wish.started ? 'added to' : 'planned in'} ${bed.name}`;
  return isIn(bed, plan) ? `${amount}: plan changed` : `${amount} moved to ${bed.name}`;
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
