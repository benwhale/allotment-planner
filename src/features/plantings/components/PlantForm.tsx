import { useEffect, useMemo, useRef, useState } from 'react';
import { saved } from '@/app/shell';
import { cropFrom, type PacketBox, packetsFor, startsFrom } from '@/domain/seeds';
import type { Bed, Crop, GrowItem } from '@/domain/types';
import { Button } from '@/ui/Button';
import { plural } from '@/ui/format';
import { SaveBar } from '@/ui/SaveBar';
import {
  adviceFor,
  bySeriousness,
  type Records,
  recordsWithout,
  upsetAdvice,
} from '../model/advice';
import type { Grown } from '../model/grown';
import { usualSharers } from '../model/guests';
import { askedOn, type Filled, listedWith, type VarietyChoice } from '../model/known';
import { isFromBox, takenFrom } from '../model/packet';
import { type Place, type Proposal, startedToday } from '../model/propose';
import { begunWith, knownFor, proposalClear, type Subject, varietyIn } from '../model/subject';
import { doneToday, type Own, shareGround, type When, whenProblem } from '../model/when';
import { aboutWords, amountWords, doneWords, nounsOf, proposalWords } from '../model/words';
import { previewOf, usePreview } from '../preview';
import { replan, type Saved, type Steps, savePlantings } from '../writes';
import { AdviceList } from './AdviceList';
import { AmongPart, SharingSwitch } from './AmongParts';
import { AmountPart, RepeatPart } from './AmountParts';
import { DateChain } from './DateChain';
import { FormPart } from './FormPart';
import { SupportPart } from './SupportParts';
import type { FormPlace } from './use-planting-links';
import { chosenFrom, useSharing } from './use-sharing';
import { VarietyPicker } from './VarietyPicker';
import { MethodField, WhenFields } from './WhenFields';

/**
 * Everything about a planting, filled in already: a new one, one from the grow list, or a plan that
 * is changed. It opens with the date, which is what people want to settle first. The user changes
 * what they like and saves, and until it is ticked off as done it stays a plan.
 */
export function PlantForm({
  bed,
  subject: asked,
  place,
  all,
  records,
  items,
  box,
  at,
  onChangeCrop,
  onSaved,
  save: keep = (title, write) => saved(title, write()),
}: {
  bed: Bed;
  subject: Subject;
  place: Place;
  /** Everything on the plot, for what shares its ground. */
  all: readonly Grown[];
  records: Records;
  /** The grow list, for a crop that is on it but was not picked from it. */
  items: readonly GrowItem[];
  /** The seed box, for what there is to start it from. */
  box: PacketBox;
  /** The question that it is opened for, if that is not the first one. */
  at?: FormPlace | undefined;
  onChangeCrop: () => void;
  onSaved: () => void;
  /** Where a mode has a way of its own to say what was done and to undo it. */
  save?: (title: string, write: (steps?: Steps) => Saved) => Promise<boolean>;
}) {
  const { crop, item, plan } = asked;
  const { today } = place;
  const [sharers] = useState(() => asked.sharers ?? usualSharers(asked, { bed, place, all }));
  const subject = { ...asked, sharers };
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
  const [begun] = useState<Filled>(() => ({
    own: asked.isDone
      ? doneToday(opened.own, startedToday({ crop, variety: varietyIn(crop, choice.id) }, place))
      : begunWith(startFrom(subject.packetId, opened.own), subject),
    variety: choice,
  }));
  const [own, setOwn] = useState<Own>(begun.own);
  /** Nobody asked for what comes with a suggestion, so it does not change what the grow list says. */
  const setBefore = subject.dates && !plan ? begun : opened;
  const change = (part: Own) => setOwn((before) => ({ ...before, ...part }));
  const taken = takenFrom(choice, crop, packets, {
    method: own.method,
    // What was there before the app is not from what is in the box now, but what was sown today is. A plan keeps the packet that it has.
    mayPick: own.started
      ? Boolean(asked.isDone) && isFromBox(crop, own.started)
      : !plan || choice.packetId === undefined,
  });
  const { packet } = taken;
  const variety = varietyIn(crop, taken.variety.id);
  const from = useMemo(() => (packet ? cropFrom(packet) : crop), [packet, crop]);

  const before = useMemo(() => recordsWithout(records, plan?.plantings ?? []), [records, plan]);
  const proposal = useMemo(
    () => proposalClear({ crop, variety }, own, { ...place, bed, records: before }, from),
    [crop, variety, own, place, bed, before, from],
  );
  const sharing = useSharing({ subject, own, from, proposal, bed, place, all, records, items });
  const { guests, companions, along, takenIn } = sharing;

  const problem = whenProblem(proposal.wish, today);
  const advice = useMemo(
    // There is no point in advice on a day that has to change.
    () =>
      problem
        ? []
        : bySeriousness([
            ...adviceFor(proposal, bed, place, sharing.records),
            ...upsetAdvice(proposal),
          ]),
    [problem, proposal, bed, place, sharing.records],
  );

  const showOnMap = usePreview((s) => s.show);
  const replaced = plan?.plantings;
  useEffect(
    () => showOnMap(previewOf(proposal, bed, { instead: replaced, companions })),
    [showOnMap, proposal, bed, replaced, companions],
  );
  useEffect(() => () => showOnMap(null), [showOnMap]);

  // It begins with its first question, however far down the list the crop was, or with the one that it
  // is opened for. A sheet at half the height of the screen has no room for more above it.
  const top = useRef<HTMLElement>(null);
  const support = useRef<HTMLElement>(null);
  useEffect(() => {
    const first = (at === 'support' && support.current) || top.current;
    first?.scrollIntoView({ block: 'start' });
  }, [at]);

  const [isSaving, setSaving] = useState(false);
  const { sowings, wish, follows } = proposal;
  /** What is planned with it in one go. What is there already has been planned before. */
  const planned = [...along.map(({ grown }) => grown.crop), ...guests.map((guest) => guest.crop)];
  const save = async () => {
    setSaving(true);
    const chosen = {
      proposal,
      bed,
      variety: taken.variety,
      asked: askedOn({ own, variety: choice }, setBefore, {
        crop,
        methodId: wish.method.id,
        variety: taken.variety,
      }),
    };
    const title = doneWords(proposal, bed, plan, planned);
    const listed = item ?? listedWith(proposal, taken.variety, items, records.plantings, today);
    const followers = [...along, ...takenIn];
    const write = (steps?: Steps) =>
      plan
        ? replan(plan.plantings, chosen, title, { ...steps, followers })
        : savePlantings({ ...chosen, growItemId: listed?.id }, title, {
            ...steps,
            guests: guests.map((guest) => chosenFrom(guest, bed)),
            followers,
          });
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
          known={begun.own}
          ways={asked.isDone ? ['started'] : waysToSay(begun.own, plan)}
          isSuggested={!plan}
          problem={problem}
          onChange={change}
        />
        <p className="text-lead">{proposalWords(proposal, today)}</p>
        {asked.isDone && opened.own.repeat && (
          <p>This is one sowing. Plan the later ones with “Plant”.</p>
        )}
        {/* Before the advice, which comes and goes with it and would move it away under the finger. */}
        <SharingSwitch
          sharing={sharing}
          proposal={proposal}
          today={today}
          onShare={(others) => setOwn(shareGround(others, own))}
        />
        {sharing.words && <p>{sharing.words}</p>}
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

      <FormPart title="Variety">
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
      </FormPart>

      <SupportPart ref={support} proposal={proposal} bed={bed} onChange={change} />

      <AmountPart proposal={proposal} bed={bed} onChange={change} />

      <AmongPart sharing={sharing} proposal={proposal} bed={bed} />

      {guests.length === 0 && (
        <RepeatPart
          proposal={proposal}
          place={place}
          dropped={plan?.plantings.slice(sowings.length) ?? []}
          onChange={change}
        />
      )}

      <SaveBar>
        <Button block disabled={isSaving || Boolean(problem)} onClick={() => void save()}>
          {saveWords(whatFrom(proposal, planned), asked, wish, bed)}
        </Button>
      </SaveBar>
    </div>
  );
}

type Plan = Subject['plan'];

const isIn = (bed: Bed, plan: NonNullable<Plan>) => plan.bed?.id === bed.id;

/**
 * A plan that is changed can stay as it is, and so can the dates that were suggested. One that is new
 * can also be for what grows already.
 */
const waysToSay = ({ kept }: Own, plan: Plan): When[] => [
  ...(kept ? (['kept'] as const) : []),
  'best',
  'month',
  'day',
  ...(plan || kept ? [] : (['started'] as const)),
];

/** '80 leeks', '4 sowings' or '3 crops' */
const whatFrom = (proposal: Proposal, others: readonly Crop[]): string => {
  const crops = new Set([proposal.crop.id, ...others.map(({ id }) => id)]);
  if (crops.size > 1) return `${crops.size} crops`;
  const { length } = proposal.sowings;
  return length > 1 ? plural(length, 'sowing') : amountWords(proposal);
};

/** 'Plan 80 leeks', because that is all it does until they are ticked off as sown. */
function saveWords(
  what: string,
  { plan, isDone }: Pick<Subject, 'plan' | 'isDone'>,
  { started }: Proposal['wish'],
  bed: Bed,
): string {
  if (isDone) return `Log ${what}`;
  if (plan) return isIn(bed, plan) ? 'Save the plan' : `Move ${what} here`;
  return `${started ? 'Add' : 'Plan'} ${what}`;
}

/** How many plants are to come from a packet. What is scattered is not counted. */
const plantsIn = (sowings: Proposal['sowings']): number =>
  sowings.reduce((sum, { fit }) => (fit.pattern === 'scatter' ? sum : sum + fit.count), 0);
