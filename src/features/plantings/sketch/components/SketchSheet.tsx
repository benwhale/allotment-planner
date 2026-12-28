/** The sheets of the sketch. One of them is open at a time, over the mode's buttons. */
import { Check, Plus } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { ModeSheet } from '@/app/shell';
import { CropTile } from '@/art';
import { searchCrops } from '@/data/crops';
import { outlookFor } from '@/domain/grow-list';
import type { BedChoice } from '@/domain/grow-list/beds';
import { groundWords } from '@/domain/grow-list/words';
import { cropNoun, nextStart, startWords, titleOf } from '@/domain/schedule';
import { isForBeds } from '@/domain/spacing';
import type { Bed } from '@/domain/types';
import { BedChoices } from '@/ui/BedChoices';
import type { SheetSize } from '@/ui/BottomSheet';
import { Button, IconButton } from '@/ui/Button';
import { List, ListRow } from '@/ui/Card';
import { Loading } from '@/ui/EmptyState';
import { SearchField } from '@/ui/Fields';
import { AdviceList } from '../../components/AdviceList';
import { CropPicker, type Picked } from '../../components/CropPicker';
import { PlantForm } from '../../components/PlantForm';
import { useBest } from '../../components/use-best';
import { type Grown, nameOf, placeIn } from '../../model/grown';
import { besides, leaderOf } from '../../model/mix';
import { adviceOn, amongFor, leavingWith, plannedWith, wayOutOf } from '../../model/plan';
import { type Subject, varietyIn } from '../../model/subject';
import { cropsWords, lostWords, statusWords } from '../../model/words';
import { listCrop, unlistCrop } from '../../writes';
import type { Now } from '../data';
import type { Hand } from '../hand';
import { type Open, show, take, useSketch } from '../store';
import { type Doing, steps } from '../use-hands';
import { NO_BEDS, say } from '../words';

interface Props {
  now: Now;
  season: number;
  hand: Hand | null;
  choices: readonly BedChoice[] | null;
  hands: Doing;
}

/** What a sheet shows, until it has slid away. */
interface Content {
  title: string;
  about: string;
  peek?: React.ReactNode;
  children: React.ReactNode;
  size: SheetSize;
}

export function SketchSheet(props: Props) {
  const open = useSketch((s) => s.open);
  const content = contentOf(open, props);
  // A sheet that closes keeps what was in it while it slides away.
  const last = useRef<Content | null>(null);
  if (content) last.current = content;
  const { title = '', about = '', peek, children, size: first = 'half' } = last.current ?? {};
  const [sized, setSized] = useState<{ about: string; size: SheetSize } | null>(null);
  return (
    <ModeSheet
      open={content !== null}
      onClose={() => show(null)}
      title={title}
      about={about}
      peek={peek}
      size={sized?.about === about ? sized.size : first}
      onSizeChange={(size) => setSized({ about, size })}
    >
      {children}
    </ModeSheet>
  );
}

function contentOf(open: Open | null, props: Props): Content | null {
  const { now, season, hand, choices, hands } = props;
  if (!open) return null;
  const about = 'id' in open ? `${open.what} ${open.id}` : open.what;
  switch (open.what) {
    case 'plan':
    case 'change': {
      const planting = now.all.find(({ row }) => row.id === open.id);
      const bed = now.beds.find(({ id }) => id === planting?.row.bedId);
      if (!planting || !bed) return null;
      const title = nameOf(planting);
      const props = { now, planting, bed, hands };
      return open.what === 'plan'
        ? {
            title,
            about,
            size: 'peek',
            peek: <PlanPeek {...props} />,
            children: <AboutPlan {...props} />,
          }
        : { title: 'Change the plan', about, size: 'full', children: <ChangePlan {...props} /> };
    }
    case 'bed': {
      const bed = now.beds.find(({ id }) => id === open.id);
      return bed
        ? {
            title: `What goes in ${bed.name}?`,
            about,
            size: 'half',
            children: <CropForBed now={now} season={season} bed={bed} hands={hands} />,
          }
        : null;
    }
    case 'beds':
      return hand && choices
        ? {
            title: `Where will the ${cropNoun(hand.subject.crop)} go?`,
            about,
            size: 'half',
            children: <Beds now={now} hand={hand} choices={choices} hands={hands} />,
          }
        : null;
    case 'crops':
      return {
        title: `Crops for ${season}`,
        about,
        size: 'full',
        children: <Crops now={now} season={season} hands={hands} />,
      };
  }
}

// ── A plan on the plot ───────────────────────────────────────────────────────

interface PlanProps {
  now: Now;
  planting: Grown;
  bed: Bed;
  hands: Doing;
}

/** What its form would say about a plan. The first is what the sign on its tile stands for. */
function useAdvice({ now, planting, bed }: Omit<PlanProps, 'hands'>) {
  return useMemo(() => {
    const plan = plannedWith(planting, now.all);
    const all = plan.includes(planting) ? adviceOn(plan, bed, { ...now, records: now.advice }) : [];
    const isWarned = all[0] !== undefined && all[0].level !== 'tip';
    return { warning: all.slice(0, isWarned ? 1 : 0), more: all.slice(isWarned ? 1 : 0) };
  }, [now, planting, bed]);
}

/** Where it is and how it is doing, and for a plan what can be done with it. */
function PlanPeek(props: PlanProps) {
  const { planting, bed, now } = props;
  const { warning } = useAdvice(props);
  const others = now.all.filter((g) => g !== planting && leaderOf(g, now.all) === planting);
  return (
    <div className="flex flex-col gap-3">
      <p>
        {bed.name}. {statusWords(planting, now.growing.today)}
        {others.length > 0 && ` With ${cropsWords(others.map(({ crop }) => crop))} among it.`}
      </p>
      <AdviceList advice={warning} />
      {planting.status === 'planned' && <PlanActions {...props} />}
    </div>
  );
}

function PlanActions({ now, planting, hands }: PlanProps) {
  const { id } = planting.row;
  const plan = plannedWith(planting, now.all);
  const { isOpen } = wayOutOf(plan, now.all, now.items);
  const along = leavingWith(plan, now.all, now.items).flatMap(({ plantings }) => plantings);
  const lost = lostWords([...plan, ...along]);
  return (
    <>
      {lost && (
        <p>
          {isOpen ? 'Out of its bed' : 'When you drop it'}, {lost.charAt(0).toLowerCase()}
          {lost.slice(1)}
        </p>
      )}
      <div className="flex gap-2">
        <Button className="flex-1 px-1!" onClick={() => take({ kind: 'plan', id })}>
          Move
        </Button>
        <Button
          variant="secondary"
          className="flex-1 px-1!"
          onClick={() => show({ what: 'change', id })}
        >
          Change
        </Button>
        <Button
          variant={isOpen ? 'secondary' : 'destructive'}
          className="flex-1 px-1!"
          onClick={() => void hands.putBack(id)}
        >
          {isOpen ? 'Take out' : 'Drop'}
        </Button>
      </div>
    </>
  );
}

function AboutPlan(props: PlanProps) {
  const { planting, bed } = props;
  const navigate = useNavigate();
  const { more } = useAdvice(props);
  return (
    <div className="flex flex-col gap-4">
      {planting.status !== 'planned' && (
        <p>It is growing already, so the sketch leaves it where it is.</p>
      )}
      <AdviceList advice={more} />
      <Button variant="secondary" onClick={() => show({ what: 'bed', id: bed.id })}>
        Plan something else for {bed.name}
      </Button>
      <Button
        variant="quiet"
        className="-ml-4 self-start"
        onClick={() => navigate(`/planting/${encodeURIComponent(planting.row.id)}`)}
      >
        See everything about it
      </Button>
    </div>
  );
}

/** The form that it was planned with. It says what was done in the title bar, as the sketch does. */
function ChangePlan({ now, planting, bed, hands }: PlanProps) {
  const { crop } = planting;
  const [subject] = useState((): Subject => {
    const plantings = plannedWith(planting, now.all);
    const among = amongFor(plantings, bed, now.all);
    return { crop, plan: { plantings, bed }, sharers: among && { among } };
  });
  const place = useMemo(
    () => placeIn(bed, besides(subject.plan?.plantings ?? [], now.all), now.growing),
    [bed, now, subject],
  );
  return (
    <PlantForm
      bed={bed}
      subject={subject}
      place={place}
      all={now.all}
      records={now.advice}
      items={now.items}
      box={now.box}
      onChangeCrop={() => {}}
      onSaved={() => {}}
      save={(title, write) => hands.keep(write(steps), say(`${title}.`, 'Plan changed.'))}
    />
  );
}

// ── What goes in a bed ───────────────────────────────────────────────────────

function CropForBed({
  now,
  season,
  bed,
  hands,
}: {
  now: Now;
  season: number;
  bed: Bed;
  hands: Doing;
}) {
  const { growing, all, items, advice } = now;
  const place = useMemo(() => placeIn(bed, all, growing), [bed, all, growing]);
  const best = useBest(bed.id, { season });
  const pick = ({ crop, varietyId, item, suggested: like }: Picked) => {
    const variety = varietyIn(crop, varietyId);
    const wanted = item ?? { seasonYear: season, varietyId, varietyName: variety?.name };
    // As it was suggested, so that the dates that were read are the ones that it gets.
    const suggested = like && {
      method: crop.methods.find(({ id }) => id === like.methodId),
      packetId: like.packet?.id,
      dates: like.dated,
    };
    const { household } = growing;
    void hands.put({ crop, item: wanted, household, ...suggested }, bed, null);
  };
  if (!best) return <Loading />;
  return (
    <CropPicker
      best={best}
      bedId={bed.id}
      catalogue={growing.catalogue}
      items={items.filter(({ seasonYear }) => seasonYear === season)}
      place={place}
      records={advice}
      onPick={pick}
    />
  );
}

// ── Where a crop goes ────────────────────────────────────────────────────────

function Beds({
  now,
  hand,
  choices,
  hands,
}: {
  now: Now;
  hand: Hand;
  choices: readonly BedChoice[];
  hands: Doing;
}) {
  const { frost, today } = now.growing;
  const { wanted, subject } = hand;
  const outlook = useMemo(() => outlookFor(wanted, wanted, frost, today), [wanted, frost, today]);
  if (choices.length === 0) return <p>{NO_BEDS}</p>;
  return (
    <div className="flex flex-col gap-4">
      <p>
        {outlook.words}. {groundWords(subject.crop, outlook, today)}
      </p>
      <BedChoices choices={choices} onPick={({ bed }) => void hands.put(subject, bed, null)} />
    </div>
  );
}

// ── Crops to add ─────────────────────────────────────────────────────────────

function Crops({ now, season, hands }: { now: Now; season: number; hands: Doing }) {
  const { catalogue, frost, today } = now.growing;
  const [query, setQuery] = useState('');
  const matches = useMemo(
    () => searchCrops(catalogue.crops.filter(isForBeds), query),
    [catalogue, query],
  );
  const planted = useMemo(() => new Set(now.all.map(({ row }) => row.growItemId)), [now]);
  const waiting = now.items.filter((i) => i.seasonYear === season && !planted.has(i.id));
  return (
    <div className="flex flex-col gap-4">
      <SearchField label="Find a crop or variety" value={query} onChange={setQuery} />
      {matches.length === 0 && <p>Nothing matches “{query.trim()}”. Try part of the name.</p>}
      <List label="Crops">
        {matches.map(({ crop, variety }) => {
          const name = titleOf(crop, variety?.name);
          const listed = waiting.find(
            (i) => i.cropId === crop.id && (!variety || i.varietyId === variety.id),
          );
          const toggle = () => {
            const wish = {
              plotId: now.plot.id,
              cropId: crop.id,
              seasonYear: season,
              varietyId: variety?.id,
              varietyName: variety?.name,
            };
            const write = listed
              ? unlistCrop(listed, `${name} off your grow list`, steps)
              : listCrop(wish, `${name} on your grow list`, steps);
            const said = listed ? `${name} is off the list.` : `${name} is on the list.`;
            void hands.keep(write, say(said), { open: { what: 'crops' } });
          };
          return (
            <ListRow
              key={`${crop.id} ${variety?.id ?? ''}`}
              picture={<CropTile crop={crop} />}
              title={name}
              detail={startWords(crop, nextStart({ crop, variety }, frost, today), today)}
              action={
                <IconButton
                  raised
                  icon={listed ? Check : Plus}
                  pressed={listed !== undefined}
                  label={`${name} on your list for ${season}`}
                  onClick={toggle}
                />
              }
            />
          );
        })}
      </List>
    </div>
  );
}
