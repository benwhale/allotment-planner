import { Check, Plus, TriangleAlert, X } from 'lucide-react';
import { useDeferredValue, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { Screen, useSaving, useToday } from '@/app/shell';
import { CropTile } from '@/art';
import { useCatalogue, usePlot, useRows } from '@/db';
import { sownAgain, USUAL_HOUSEHOLD } from '@/domain/grow-list/numbers';
import { seasonList, type Wish } from '@/domain/grow-list/season';
import { varietyNameOf } from '@/domain/grow-list/words';
import { listOf } from '@/domain/reasons';
import { type CropResult, type ResultNames, resultsUntil } from '@/domain/results';
import { seasonAfter } from '@/domain/rotation';
import { cropNoun, isPerennial, titleOf } from '@/domain/schedule';
import { packetsIn } from '@/domain/seeds';
import type { Need, PlantsIn } from '@/domain/suggest';
import type { Bed, Crop } from '@/domain/types';
import { causeWords } from '@/services/ending/causes';
import { Button, IconButton } from '@/ui/Button';
import { Card, List, ListRow } from '@/ui/Card';
import { Chip } from '@/ui/Chip';
import { Loading } from '@/ui/EmptyState';
import { SearchField } from '@/ui/Fields';
import { plural } from '@/ui/format';
import { More } from '@/ui/More';
import { ResultNote } from '@/ui/ResultNote';
import { Split } from '@/ui/Split';
import { Stamp } from '@/ui/Stamp';
import { type Drafted, useDraft } from '../draft/data';
import { CROPS, GROW_LIST, pathToDraft, pathToNewCrop } from '../draft/paths';
import { type Tweaks, tweaksOf } from '../draft/tweaks';
import { needWords } from '../draft/words';
import { HowMuch } from '../HowMuch';
import {
  howMuchWords,
  type Known,
  listedAs,
  type Offer,
  type OfferGroup,
  offerName,
  offersFor,
  offersNamed,
} from './offers';

/** The first step of "Draft my plan": what to grow in a season, and how much of it. */
export function ChooseScreen() {
  const [params] = useSearchParams();
  const today = useToday();
  const asked = Number(params.get('season'));
  const season = asked > 2000 && asked < 2100 ? Math.round(asked) : seasonAfter(today);
  const drafted = useDraft(season);
  const plot = usePlot();
  if (!drafted || !plot) {
    return (
      <Frame season={season}>
        <Loading />
      </Frame>
    );
  }
  return <Choices key={season} drafted={drafted} plotId={plot.id} />;
}

const Frame = ({
  season,
  ...rest
}: { season: number } & Pick<Parameters<typeof Screen>[0], 'foot' | 'children'>) => (
  <Screen
    title="What to grow"
    subtitle={`In ${season}. Tap what you would like, and change it whenever you want.`}
    back={GROW_LIST}
    wide
    {...rest}
  />
);

const namesOf = (crops: readonly Crop[]) =>
  listOf(
    crops.map((crop) => cropNoun(crop)),
    'and',
  );

/** How far the list goes, in the line that is always in sight. */
function soFarWords(wishes: readonly Wish[], need: Need): string {
  if (wishes.length === 0) return 'Nothing on your list yet.';
  const staying = wishes.some(({ crop }) => isPerennial(crop));
  const notCounted = staying ? ' What stays for years is not counted.' : '';
  return `${plural(wishes.length, 'crop')} so far. ${needWords(need)}${notCounted}`;
}

function Choices({ drafted, plotId }: { drafted: Drafted; plotId: string }) {
  const { input } = drafted;
  const { season, records, items, frost, today } = input;
  const { household = USUAL_HOUSEHOLD } = records.plot;
  const already = new Map(drafted.draft.already.map(({ item, bed }) => [item.id, bed]));
  const navigate = useNavigate();
  const catalogue = useCatalogue();
  const rows = useRows('seedPackets');
  const tweaks = useMemo(() => tweaksOf(drafted), [drafted]);
  const [isSaving, saveOnce, letAgain] = useSaving();
  const [search, setSearch] = useState('');
  const sought = useDeferredValue(search).trim();

  const crops = catalogue?.crops;
  const offers = useMemo(() => {
    if (!crops || !rows) return undefined;
    const packets = packetsIn({ packets: rows, crops: records.crop, frost, today });
    return offersFor(crops, packets, input);
  }, [crops, rows, records, frost, today, input]);
  const wishes = useMemo(() => {
    const list = seasonList({ ...records, items }, season, { ...records, frost, today });
    // What was tapped last is at the top, where it can be seen to come.
    return list.wishes.sort((a, b) => b.item.createdAt - a.item.createdAt);
  }, [records, items, season, frost, today]);
  const results = useMemo(() => resultsUntil(season, records), [season, records]);
  const names = { problem: drafted.names.problem, cause: causeWords };
  // What has gone takes the focus with it.
  const heading = useRef<HTMLDivElement>(null);
  if (!crops || !offers) {
    return (
      <Frame season={season}>
        <Loading />
      </Frame>
    );
  }

  const found = sought ? offersNamed(crops, sought) : [];
  const groups: OfferGroup[] = sought
    ? found.length > 0
      ? [{ id: 'found', title: 'Crops found', offers: found }]
      : []
    : offers.groups;
  const isDrafted = wishes.some(({ item }) => item.place?.seasonYear === season);
  const draft = () =>
    saveOnce(async () => {
      // A list without any places is drafted by the page of the draft.
      if (isDrafted) await tweaks.placeNew();
      navigate(pathToDraft(season));
      letAgain();
    });
  const foot = (
    <>
      <p aria-live="polite" className="mb-2 text-small">
        {soFarWords(wishes, drafted.need)}
      </p>
      <Button block disabled={wishes.length === 0 || isSaving} onClick={draft}>
        {isDrafted ? 'Open my draft' : 'Draft my plan'}
      </Button>
    </>
  );
  return (
    <Frame season={season} foot={foot}>
      <Split
        stays="second"
        first={
          <>
            <SearchField label="Find a crop or variety" value={search} onChange={setSearch} />
            {!sought && offers.known.length > 0 && (
              <LastTime known={offers.known} drafted={drafted} tweaks={tweaks} plotId={plotId} />
            )}
            {groups.map((group) => (
              <Group key={group.id} group={group} input={input} tweaks={tweaks} plotId={plotId} />
            ))}
            {sought && found.length === 0 && (
              <Card title={`Nothing matches “${sought}”`}>
                <p>Try part of the name, or add it from what the seed packet says.</p>
                <Button
                  variant="secondary"
                  className="mt-3"
                  onClick={() => navigate(pathToNewCrop(sought))}
                >
                  Add it as your own crop
                </Button>
              </Card>
            )}
            {!sought && offers.planned.length > 0 && (
              <p>
                In a bed for {season} already: {namesOf(offers.planned)}.
              </p>
            )}
            {!sought && offers.homeless.length > 0 && (
              <p>Planned, and in need of a new bed: {namesOf(offers.homeless)}.</p>
            )}
            {!sought && (
              <Button variant="quiet" className="-ml-4 self-start" onClick={() => navigate(CROPS)}>
                Look through all the crops
              </Button>
            )}
          </>
        }
        second={
          <div ref={heading} tabIndex={-1} className="outline-none">
            {wishes.length > 0 && (
              <Card title={`Your list for ${season}`}>
                <div className="flex items-center justify-between gap-3">
                  <p className="text-small">
                    Plant numbers are for {household === 1 ? '1 person' : `${household} people`}.
                  </p>
                  <Button
                    variant="quiet"
                    aria-label="Change how many people you grow for"
                    onClick={() => navigate('/settings#household')}
                  >
                    Change
                  </Button>
                </div>
                <ul aria-label={`Your list for ${season}`} className="divide-y divide-line">
                  {wishes.map((wish) => (
                    <WishRow
                      key={wish.item.id}
                      wish={wish}
                      result={results.get(wish.crop.id)}
                      names={names}
                      season={season}
                      inBed={drafted.plantsOf(wish.item.id)}
                      household={records.plot.household}
                      bed={already.get(wish.item.id)}
                      tweaks={tweaks}
                      onGone={() => heading.current?.focus({ preventScroll: true })}
                    />
                  ))}
                </ul>
              </Card>
            )}
          </div>
        }
      />
    </Frame>
  );
}

/** More than these are behind a button, so that the other crops are not far down a phone. */
const FIRST_SHOWN = 6;

/** What did well, what failed and why, each with a way to grow it again. */
function LastTime({
  known,
  drafted: {
    input,
    names: { problem },
  },
  tweaks,
  plotId,
}: {
  known: readonly Known[];
  drafted: Drafted;
  tweaks: Tweaks;
  plotId: string;
}) {
  const names = { problem, cause: causeWords };
  const rows = (some: readonly Known[], label: string) => (
    <List label={label}>
      {some.map((offer) => {
        const listed = listedAs(offer, input);
        const isOn = listed.length > 0;
        const name = offerName(offer);
        return (
          <ListRow
            key={offer.crop.id}
            picture={<CropTile crop={offer.crop} />}
            title={name}
            detail={
              <ResultNote
                result={offer.result}
                names={names}
                wanted={input.records.variety(offer.crop.id, offer.varietyId)}
              />
            }
            action={
              <IconButton
                raised
                icon={isOn ? Check : Plus}
                pressed={isOn}
                label={`Grow again: ${name}`}
                onClick={() =>
                  void (isOn ? tweaks.unlist(offer.crop, listed) : tweaks.list([offer], plotId))
                }
              />
            }
          />
        );
      })}
    </List>
  );
  const more = known.slice(FIRST_SHOWN);
  return (
    <Card title="How it went last time">
      {rows(known.slice(0, FIRST_SHOWN), 'How it went last time')}
      {more.length > 0 && (
        <More label={`Show ${more.length} more`}>
          <div className="border-t border-line">{rows(more, 'More of how it went')}</div>
        </More>
      )}
    </Card>
  );
}

function Group({
  group: { id, title, offers },
  input,
  tweaks,
  plotId,
}: {
  group: OfferGroup;
  input: Drafted['input'];
  tweaks: Tweaks;
  plotId: string;
}) {
  const isListed = (offer: Offer) => listedAs(offer, input).length > 0;
  const left = offers.filter((offer) => !isListed(offer));
  return (
    <Card
      title={title}
      aside={
        id === 'box' &&
        left.length > 1 && (
          <Button variant="secondary" onClick={() => void tweaks.list(left, plotId)}>
            Add all
          </Button>
        )
      }
    >
      <ul aria-label={title} className="flex flex-wrap gap-2">
        {offers.map((offer) => {
          const listed = listedAs(offer, input);
          const isOn = listed.length > 0;
          return (
            <li key={`${offer.crop.id} ${offer.isOfVariety ? offer.varietyId : ''}`}>
              <Chip
                selected={isOn}
                icon={isOn ? Check : Plus}
                className="shrink text-left"
                onClick={() =>
                  void (isOn ? tweaks.unlist(offer.crop, listed) : tweaks.list([offer], plotId))
                }
              >
                {offerName(offer)}
              </Chip>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

/** A crop on the list, with how much of it there is to be. */
function WishRow({
  wish,
  result,
  names,
  season,
  inBed,
  household,
  bed,
  tweaks,
  onGone,
}: {
  wish: Wish;
  /** How the crop did the last time. */
  result: CropResult | undefined;
  names: ResultNames;
  season: number;
  inBed: PlantsIn | null;
  /** How many people the plot feeds. */
  household: number | undefined;
  /** The one that has the crop for this season already. */
  bed: Bed | undefined;
  tweaks: Tweaks;
  onGone: () => void;
}) {
  const { item, crop, variety, outlook, caution } = wish;
  const name = titleOf(crop, varietyNameOf(item, variety));
  return (
    <li className="py-3">
      <fieldset aria-label={name} className="min-w-0">
        <div className="flex items-start gap-3">
          <CropTile crop={crop} />
          <div className="min-w-0 flex-1">
            <p className="font-semibold">{name}</p>
            <p className="text-small text-ink-muted">
              {outlook.words}. {howMuchWords(wish, inBed, household)}
              {item.leftOut === season && ' Left out of the draft for now.'}
              {bed && ` ${bed.name} has it already, so the draft leaves it out.`}
            </p>
            {result && <ResultNote result={result} names={names} wanted={variety} />}
            {caution && (
              <Stamp tone="soon" icon={TriangleAlert} detail={caution.detail}>
                {caution.title}.
              </Stamp>
            )}
          </div>
          <IconButton
            icon={X}
            label={`Take off the list: ${name}`}
            className="-mr-3"
            onClick={() => {
              onGone();
              void tweaks.unlist(crop, [item]);
            }}
          />
        </div>
        <div className="mt-2 flex flex-col gap-2 computer:mt-1 computer:flex-row computer:flex-wrap computer:items-end computer:gap-x-4 computer:pl-15">
          <HowMuch
            crop={crop}
            item={item}
            household={household}
            of={name}
            onChange={(asked) => void tweaks.ask(wish, asked)}
          />
          <div className="flex flex-wrap gap-2">
            <Chip
              selected={item.mustHave === true}
              icon={item.mustHave ? Check : Plus}
              onClick={() => void tweaks.ask(wish, { mustHave: !item.mustHave || undefined })}
            >
              Must have
            </Chip>
            {crop.succession && (
              <Chip
                selected={item.succession === true}
                icon={item.succession ? Check : Plus}
                onClick={() => void tweaks.ask(wish, sownAgain(crop, item, !item.succession))}
              >
                Keep it coming
              </Chip>
            )}
          </div>
        </div>
      </fieldset>
    </li>
  );
}
