import { RotateCcw, Ruler, Shovel, Sprout, Sun } from 'lucide-react';
import { useMemo } from 'react';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router';
import { Screen } from '@/app/shell';
import { CropTile } from '@/art';
import { problemById, problemsOf } from '@/data/problems';
import { useRow, useSetting } from '@/db';
import { listOf, small } from '@/domain/reasons';
import { countsAs, rotationGroups } from '@/domain/rotation';
import { cropNoun, isPerennial, startWords } from '@/domain/schedule';
import { inOrder, isUsedUp } from '@/domain/seeds';
import type { Crop } from '@/domain/types';
import { causeWords } from '@/services/ending/causes';
import { Button } from '@/ui/Button';
import { Card, List, ListRow } from '@/ui/Card';
import { Tag } from '@/ui/Chip';
import { EmptyState, Loading } from '@/ui/EmptyState';
import { plural } from '@/ui/format';
import { WaterIcon } from '@/ui/icons';
import { ResultNote } from '@/ui/ResultNote';
import { Section } from '@/ui/Section';
import { Split } from '@/ui/Split';
import { type Library, useLibrary, useOwnVarieties, usePackets, useResults } from '../data';
import { lotsOf } from '../model/in-plan';
import { harmWords } from '../model/problems';
import { anotherLot } from '../model/want';
import { type Way, waysToGrow } from '../model/ways';
import {
  firstCropWords,
  jobsOf,
  milestoneFact,
  pickingWords,
  placeFact,
  roomFact,
  rotationWords,
  seedLifeWords,
  soilFact,
  successionWords,
  varietyWords,
  waterFact,
} from '../model/words';
import {
  CROPS,
  type CropDialog,
  pathToCrop,
  pathToEditCrop,
  pathToPlanting,
  pathToProblem,
  useLeave,
} from '../paths';
import { BedChooser } from './BedChooser';
import { InPlanPart } from './InPlanPart';
import { OwnVarietyDialog } from './OwnVarietyDialog';
import { SeedsPart } from './SeedsPart';
import { Sources } from './Sources';
import { useGrowList } from './use-grow-list';
import { VarietyDialog } from './VarietyDialog';
import { WantDialog } from './WantDialog';
import { WayPart } from './WayPart';

/** Everything the library knows about a crop, starting with when and how to start it. */
export function CropPage() {
  const { id = '' } = useParams();
  const library = useLibrary();
  const crop = library?.catalogue.crop(id);
  if (!library) {
    return (
      <Screen title="Crop" back={CROPS}>
        <Loading />
      </Screen>
    );
  }
  if (!crop) {
    return (
      <Screen title="Crop" back={CROPS}>
        <EmptyState icon={Sprout} title="This crop is not in the library">
          If it was one of your own, it may have been deleted.
        </EmptyState>
      </Screen>
    );
  }
  return <Page key={crop.id} library={library} crop={crop} />;
}

/** Kept with what was opened from the page, so that closing it goes back there. */
interface Opened {
  isOnPage?: boolean;
  /** How many dialogs were opened from the page, one from another, up to this one. */
  dialogs?: number;
}

function Page({ library, crop }: { library: Library; crop: Crop }) {
  const { frost, today } = library;
  const navigate = useNavigate();
  const leave = useLeave();
  const [params] = useSearchParams();
  const { dialogs = 0 } = (useLocation().state ?? {}) as Opened;
  const ways = useMemo(() => waysToGrow({ crop }, frost, today), [crop, frost, today]);
  const [first, ...others] = ways;
  const variety = library.catalogue.variety(crop.id, params.get('variety') ?? undefined);
  const action = params.get('do');
  const item = useRow('growItems', params.get('item') ?? undefined);
  const moving = useRow('plantings', params.get('planting') ?? undefined);
  const packet = useRow('seedPackets', params.get('packet') ?? undefined);
  const ownRow = useOwnVarieties(crop.id)?.find((row) => row.variety.id === variety?.id) ?? null;
  // A dialog is in the address, so that Back closes it. One that was opened from the list of crops
  // has no page under it to go back to, so its address gives way to that of the page.
  const open = (what: CropDialog) =>
    navigate(pathToCrop(crop.id, what), { state: { dialogs: dialogs + 1 } satisfies Opened });
  const close = () =>
    dialogs > 0 ? navigate(-1) : navigate(pathToCrop(crop.id), { replace: true });
  const growList = useGrowList(library);
  const packets = usePackets(library);
  const results = useResults(library);
  // They stand near the top. If they came later than the rest, that would move from under the finger.
  if (growList === undefined || !packets || !results) {
    return (
      <Screen title={crop.name} back={CROPS}>
        <Loading />
      </Screen>
    );
  }
  const result = results.get(crop.id);
  const kept = inOrder(
    packets.filter((from) => from.crop.id === crop.id && !isUsedUp(from.packet)),
  );
  return (
    <Screen title={crop.name} back={CROPS} wide>
      <Split
        first={
          <>
            <Head crop={crop} way={first} library={library} />
            {result && (
              <ResultNote
                result={result}
                names={{ problem: (problem) => problemById(problem)?.name, cause: causeWords }}
              />
            )}
            {growList && (
              <InPlanPart library={library} crop={crop} growList={growList} onOpen={open} />
            )}
            {kept.length > 0 && <SeedsPart packets={kept} today={today} />}
            {library.catalogue.isCustom(crop.id) && (
              <Button
                variant="secondary"
                onClick={() =>
                  navigate(pathToEditCrop(crop.id), { state: { isOnPage: true } satisfies Opened })
                }
              >
                Change or delete it
              </Button>
            )}
            {first && (
              <Card title="When">
                <div className="flex flex-col gap-3">
                  {others.length > 0 && <p className="font-semibold">{first.method.label}</p>}
                  <WayPart crop={crop} way={first} today={today} />
                  {crop.succession && <p>{successionWords(crop)}</p>}
                </div>
              </Card>
            )}
            {others.length > 0 && (
              <div>
                {others.map((way) => (
                  <Section key={way.method.id} title={`Or: ${small(way.method.label)}`}>
                    <WayPart crop={crop} way={way} today={today} />
                  </Section>
                ))}
              </div>
            )}
          </>
        }
        second={
          <>
            <Needs crop={crop} library={library} />
            <Ready crop={crop} />
            <div>
              <Signs crop={crop} />
              <Jobs crop={crop} />
              <Varieties crop={crop} library={library} onOpen={open} />
              <Problems crop={crop} />
              <About crop={crop} isOwn={library.catalogue.isCustom(crop.id)} />
            </div>
          </>
        }
      />
      {action === 'plant' ? (
        item !== undefined &&
        moving !== undefined &&
        packet !== undefined && (
          <BedChooser
            library={library}
            crop={crop}
            variety={variety}
            item={moving ? null : (item ?? growList?.meant(crop, variety) ?? null)}
            packet={packet?.cropId === crop.id ? packet : null}
            method={crop.methods.find((method) => method.id === params.get('method'))}
            moving={moving}
            onClose={moving ? () => leave(1, pathToPlanting(moving.id)) : close}
          />
        )
      ) : action === 'want' ? (
        item && (
          <WantDialog
            key={item.id}
            library={library}
            crop={crop}
            item={item}
            onSave={async (fields) => (await growList?.change(crop, item, fields)) ?? false}
            onSaved={close}
            onClose={close}
          />
        )
      ) : action === 'another' ? (
        growList && (
          <WantDialog
            library={library}
            crop={crop}
            item={anotherLot(crop, lotsOf(crop, growList.inPlan(crop), library), library)}
            title={`Another lot of ${cropNoun(crop)}`}
            onSave={(fields) => growList.addAnother(crop, fields)}
            onSaved={close}
            onClose={close}
          />
        )
      ) : action === 'variety' ? (
        <OwnVarietyDialog
          key={ownRow?.id ?? 'new'}
          crop={crop}
          row={ownRow}
          onSaved={close}
          onDeleted={() => leave(dialogs, pathToCrop(crop.id))}
          onClose={close}
        />
      ) : (
        variety && (
          <VarietyDialog
            library={library}
            crop={crop}
            variety={variety}
            packets={kept}
            onListed={close}
            onChooseBed={() => open({ do: 'plant', variety: variety.id })}
            onChange={ownRow ? () => open({ variety: variety.id, do: 'variety' }) : undefined}
            onClose={close}
          />
        )
      )}
    </Screen>
  );
}

interface PartProps {
  crop: Crop;
}

/** What it looks like, when to start and when to pick: enough to decide whether to grow it. */
function Head({ crop, way, library }: PartProps & { way: Way | undefined; library: Library }) {
  const picking = way?.bars.find(({ look }) => look === 'harvest');
  const family = rotationGroups[countsAs(crop)];
  const hasFamily = !['flexible', 'perennial', 'green-manure'].includes(countsAs(crop));
  return (
    <>
      <div className="flex items-center gap-4">
        <span className="shrink-0">
          <CropTile crop={crop} size={96} />
        </span>
        <p className="text-lead">
          {way && `${startWords(crop, way, library.today)}. `}
          {picking && `${picking.label} ${picking.when}.`}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {library.catalogue.isCustom(crop.id) && <Tag>Your own</Tag>}
        {hasFamily && <Tag>{family.name}</Tag>}
        <Tag>{HARDINESS[crop.hardiness]}</Tag>
        {isPerennial(crop) && <Tag>Comes back every year</Tag>}
      </div>
      {crop.notes && <p>{crop.notes}</p>}
    </>
  );
}

const HARDINESS: Record<Crop['hardiness'], string> = {
  hardy: 'Hardy',
  'half-hardy': 'Half-hardy',
  tender: 'Tender',
};

function Needs({ crop, library }: PartProps & { library: Library }) {
  const unit = useSetting('lengthUnit') ?? 'm';
  const rotation = rotationWords(crop, library.catalogue.crop);
  return (
    <Card title="What it needs">
      <List label="What it needs">
        <ListRow icon={Ruler} {...roomFact(crop, unit)} />
        <ListRow icon={WaterIcon} {...waterFact(crop)} />
        <ListRow icon={Shovel} {...soilFact(crop)} />
        <ListRow icon={Sun} {...placeFact(crop)} />
        {rotation.length > 0 && (
          <ListRow icon={RotateCcw} title="Rotation" detail={rotation.join(' ')} />
        )}
      </List>
    </Card>
  );
}

function Ready({ crop }: PartProps) {
  const { readyWhen } = crop.harvest;
  return (
    <Card title="When it is ready">
      <div className="flex flex-col gap-2">
        {readyWhen && <p>{readyWhen}</p>}
        <p>
          {pickingWords(crop)} {firstCropWords(crop)}
        </p>
      </div>
    </Card>
  );
}

function Signs({ crop }: PartProps) {
  const { milestones = [] } = crop;
  if (milestones.length === 0) return null;
  return (
    <Section title="Signs on the way">
      <List label="Signs on the way">
        {milestones.map((milestone) => (
          <ListRow key={milestone.key} {...milestoneFact(milestone, crop)} />
        ))}
      </List>
    </Section>
  );
}

function Jobs({ crop }: PartProps) {
  const jobs = jobsOf(crop);
  if (jobs.length === 0) return null;
  return (
    <Section title="Jobs along the way">
      <List label="Jobs along the way">
        {jobs.map((job) => (
          <ListRow key={`${job.title} ${job.detail}`} {...job} />
        ))}
      </List>
    </Section>
  );
}

function Varieties({
  crop,
  library: { frost, today },
  onOpen,
}: PartProps & { library: Library; onOpen: (what: CropDialog) => void }) {
  const { varieties } = crop;
  const count = varieties.length;
  return (
    <Section title={count > 0 ? plural(count, 'variety', 'varieties') : 'Varieties'}>
      {count > 0 && (
        <List label="Varieties">
          {varieties.map((variety) => (
            <ListRow
              key={variety.id}
              title={variety.name}
              detail={varietyWords(variety, crop, frost, today)}
              onSelect={() => onOpen({ variety: variety.id })}
            />
          ))}
        </List>
      )}
      <Button variant="secondary" className="mt-3" onClick={() => onOpen({ do: 'variety' })}>
        Add a variety
      </Button>
    </Section>
  );
}

function Problems({ crop }: PartProps) {
  const navigate = useNavigate();
  const problems = problemsOf(crop);
  if (problems.length === 0) return null;
  return (
    <Section title="What can go wrong">
      <List label="What can go wrong">
        {problems.map((found) => (
          <ListRow
            key={found.problem.id}
            title={found.problem.name}
            detail={harmWords(found)}
            onSelect={() => navigate(pathToProblem(found.problem.id))}
          />
        ))}
      </List>
    </Section>
  );
}

function About({ crop, isOwn }: PartProps & { isOwn: boolean }) {
  const { binomial, aliases, seedLifeYears, quality, sources } = crop;
  return (
    <Section title="More about it">
      <div className="flex flex-col gap-2">
        {binomial && (
          <p>
            Its Latin name is <i>{binomial}</i>.
          </p>
        )}
        {aliases.length > 0 && <p>Also called {listOf(aliases, 'or')}.</p>}
        {seedLifeYears && <p>{seedLifeWords(seedLifeYears)}</p>}
        {quality === 'unreviewed' && !isOwn && <p>These figures have not been checked yet.</p>}
        <Sources pages={sources} />
      </div>
    </Section>
  );
}
