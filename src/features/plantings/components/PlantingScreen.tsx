import { CircleHelp, Sprout } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { useParams } from 'react-router';
import { ErrorBoundary, Screen, saved, useExtensions, useSaving, useToday } from '@/app/shell';
import { useRow, useRows, useSetting } from '@/db';
import { cropCount, isLeftOutOf } from '@/domain/schedule';
import { isUsedUp, type PacketBox, packetsIn, packetWords } from '@/domain/seeds';
import { fitOf, hostOf } from '@/domain/sharing';
import { failedAnswers } from '@/domain/tasks';
import type { Bed, Planting as PlantingRow } from '@/domain/types';
import { causesFor, causeWords, fail, sayWhy, takeBack, whyOf } from '@/services/ending';
import { useForecast } from '@/services/forecast';
import { Button } from '@/ui/Button';
import { Card, List, ListRow } from '@/ui/Card';
import { ChipChoice } from '@/ui/ChipChoice';
import { Dialog } from '@/ui/Dialog';
import { EmptyState, Loading } from '@/ui/EmptyState';
import { FailedDialog } from '@/ui/FailedDialog';
import { TextField } from '@/ui/Fields';
import { formatSize } from '@/ui/format';
import { SeedStamp } from '@/ui/SeedStamp';
import { Split } from '@/ui/Split';
import { Stamp } from '@/ui/Stamp';
import { usePacketBox, usePlantings } from '../data';
import { placesAdvice } from '../model/advice';
import { type Grown, nameOf, type Series, seriesOf } from '../model/grown';
import { nextTime } from '../model/plan';
import { isStanding, togetherWith } from '../model/reshape';
import { dateProblem } from '../model/steps';
import { cropLabel, cropsWords, fitWords, progressOf, statusWords } from '../model/words';
import { confirmPlanting, planAgain, removePlantings, setNotes } from '../writes';
import { AdviceList } from './AdviceList';
import { ChangePlan, GiveUpPlan } from './PlanParts';
import { GrowAmong, matesNow, SameGround } from './SameGround';
import { Steps } from './Steps';
import { SupportCard } from './SupportParts';
import { pathToBed, usePlantingLinks } from './use-planting-links';
import { VarietyDialog } from './VarietyDialog';

/** One planting: how it is doing, its steps to tick off, and everything that can be changed. */
export function PlantingScreen() {
  const { id } = useParams();
  const all = usePlantings();
  const grown = all?.find((g) => g.row.id === id);
  const bedId = grown?.row.bedId ?? undefined;
  const bed = useRow('beds', bedId);
  const box = usePacketBox();
  if (!all || !box || (bedId && bed === undefined)) {
    return (
      <Screen title="Planting" back="/plot">
        <Loading />
      </Screen>
    );
  }
  if (!grown) {
    return (
      <Screen title="Planting" back="/plot">
        <EmptyState icon={Sprout} title="This is not on the plot any more">
          It may have been deleted, or added on another device.
        </EmptyState>
      </Screen>
    );
  }
  const series = seriesOf(grown, all);
  return (
    <Planting
      key={grown.row.id}
      grown={grown}
      bed={bed ?? null}
      series={series}
      all={all}
      box={box}
    />
  );
}

interface PartProps {
  grown: Grown;
  bed: Bed | null;
  series: Series | null;
}

function Planting({
  grown,
  bed,
  series,
  all,
  box,
}: PartProps & { all: readonly Grown[]; box: PacketBox }) {
  const today = useToday();
  const sections = useExtensions('plantingSections');
  const forecast = useForecast(grown.row.id);
  const { row, crop, status } = grown;
  const isPlan = status === 'planned';
  // Until the last of it is picked, the forecast has a place of its own further down.
  const isForeseen = forecast && !isPlan && !row.actual.lastHarvest;
  const opening = isForeseen && progressOf(grown, today, forecast).done;
  const fit = bed && row.layout !== 'broadcast' ? fitOf(grown, bed, all) : null;
  const amount = fit ? cropCount(crop, fit.count) : cropLabel(crop);
  const where = bed ? `in ${bed.name}` : 'not in a bed yet';
  const which = series ? `Sowing ${series.nth} of ${series.all.length}. ` : '';
  return (
    <Screen
      title={nameOf(grown)}
      subtitle={`${which}${amount} ${where}.`}
      back={pathToBed(row.bedId)}
      wide
    >
      <Split
        first={
          <>
            <p className="text-lead">
              {[opening || statusWords(grown, today, forecast), whyWords(row)]
                .filter(Boolean)
                .join(' ')}
            </p>
            <ToDecide grown={grown} bed={bed} all={all} />
            {sections.map(({ id, Component }) => (
              <ErrorBoundary key={id} inline>
                <Component plantingId={row.id} />
              </ErrorBoundary>
            ))}
            {isPlan && <ChangePlan grown={grown} bed={bed} series={series} />}
            <Card title="Steps">
              <Steps grown={grown} series={series} />
            </Card>
            {series && <OtherSowings series={series} />}
          </>
        }
        second={
          <>
            <SameGround grown={grown} all={all} />
            <Space grown={grown} bed={bed} all={all} />
            <SupportCard grown={grown} bed={bed} all={all} />
            <VarietyPart grown={grown} series={series} box={box} />
            <Notes grown={grown} />
            {isPlan ? (
              <GiveUpPlan grown={grown} bed={bed} series={series} all={all} />
            ) : (
              <Removal grown={grown} series={series} />
            )}
          </>
        }
      />
    </Screen>
  );
}

/** 'Late blight.', and what the user wrote about it. */
const whyWords = ({ failed, failedWhy }: PlantingRow): string =>
  failed
    ? [causeWords(failedWhy), failedWhy?.note]
        .flatMap((words) => (words ? `${words}.` : []))
        .join(' ')
    : '';

/** What only the user can say: whether a guess is right, and what to do about a missed season. */
function ToDecide({ grown, bed, all }: Omit<PartProps, 'series'> & { all: readonly Grown[] }) {
  const items = useRows('growItems') ?? [];
  const { chooseBed } = usePlantingLinks();
  if (grown.expectation.lapsed) {
    const next = nextTime(grown, bed, all);
    const along = next.followers.map((follower) => follower.grown.crop);
    const detail = ['It can be planned again for the next one.'];
    if (along.length > 0) detail.push(`The ${cropsWords(along)} among it go along.`);
    const again = () => planAgain(next, grown, { items, plantings: all }, 'Plan again');
    return (
      <Notice title="Too late this season." detail={detail.join(' ')}>
        <Button variant="secondary" onClick={() => void saved('Planned again', again())}>
          Plan it again
        </Button>
      </Notice>
    );
  }
  if (!bed && isStanding([grown])) {
    return (
      <Notice title="Where is it?" detail="It is planted out, and no bed is noted for it.">
        <Button variant="secondary" onClick={() => chooseBed(grown)}>
          Choose its bed
        </Button>
      </Notice>
    );
  }
  if (grown.status === 'failed' && !grown.row.failedWhy && !isLeftOutOf(grown.row)) {
    return <WhyNotice grown={grown} />;
  }
  if (!grown.row.needsConfirm) return null;
  const title = `${cropLabel(grown.crop)} checked`;
  return (
    <Notice
      title="Check this."
      detail="Its dates or its space were filled in for you. See whether they are right."
    >
      <Button variant="secondary" onClick={() => void saved(title, confirmPlanting(grown, title))}>
        They are right
      </Button>
    </Notice>
  );
}

function Notice({
  title,
  detail,
  children,
}: {
  title: string;
  detail: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col items-start gap-3">
      <Stamp tone="soon" icon={CircleHelp} detail={detail}>
        {title}
      </Stamp>
      {children}
    </div>
  );
}

function OtherSowings({ series }: { series: Series }) {
  const today = useToday();
  const { openInstead } = usePlantingLinks();
  return (
    <Card title="Repeat sowings">
      <List label="The other sowings">
        {series.all.map(
          (sowing, i) =>
            i + 1 !== series.nth && (
              <ListRow
                key={sowing.row.id}
                title={`Sowing ${i + 1}`}
                detail={statusWords(sowing, today)}
                onSelect={() => openInstead(sowing)}
              />
            ),
        )}
      </List>
    </Card>
  );
}

function Space({ grown, bed, all }: Omit<PartProps, 'series'> & { all: readonly Grown[] }) {
  const { showBed, changeSpace, chooseBed } = usePlantingLinks();
  const isGone = grown.status === 'cleared' || grown.status === 'failed';
  const isStarted = !isGone && grown.status !== 'planned';
  const unit = useSetting('lengthUnit') ?? 'm';
  const { region } = grown.row;
  const host = hostOf(grown, all);
  const size = region ? `It takes ${formatSize(region, unit)}. ` : 'It fills the whole bed. ';
  const fit = bed && fitOf(grown, bed, all);
  return (
    <Card title="Space">
      {fit ? (
        <div className="flex flex-col gap-3">
          <p>
            {!host && size}
            {fitWords(fit, unit, host?.crop)}.
          </p>
          {host && <AdviceList advice={placesAdvice(fit, [host])} />}
          <div className="flex flex-wrap gap-3">
            <Button variant="secondary" onClick={() => showBed(bed.id)}>
              Show {bed.name}
            </Button>
            {!isGone && (
              <Button variant="secondary" onClick={() => changeSpace(grown)}>
                Change the space
              </Button>
            )}
            {isStarted && (
              <Button variant="secondary" onClick={() => chooseBed(grown)}>
                {isStanding(togetherWith(grown, all))
                  ? 'It is in another bed'
                  : 'Move to another bed'}
              </Button>
            )}
            {matesNow(grown, all).length === 0 && <GrowAmong grown={grown} />}
          </div>
        </div>
      ) : (
        <div className="flex flex-col items-start gap-3">
          <p>
            {isStanding([grown])
              ? 'No bed is noted for it.'
              : 'It has no bed yet. In pots at home it can wait for one until it is planted out.'}
          </p>
          {isStarted && !isStanding([grown]) && (
            <Button onClick={() => chooseBed(grown)}>Choose a bed</Button>
          )}
        </div>
      )}
    </Card>
  );
}

function VarietyPart({ grown, series, box }: Omit<PartProps, 'bed'> & { box: PacketBox }) {
  const [isOpen, setOpen] = useState(false);
  const { showPacket } = usePlantingLinks();
  const { variety, row, crop } = grown;
  const name = variety?.name ?? row.varietyName;
  const [packet] = packetsIn({
    ...box,
    packets: box.packets.filter(({ id }) => id === row.seedPacketId),
  });
  return (
    <Card title="Variety">
      <p>{name ? `${name}.` : 'Not noted.'}</p>
      {packet && (
        <List label="Seed packet">
          <ListRow
            title="From your seed box"
            detail={packetWords(packet.packet, crop)}
            aside={
              !isUsedUp(packet.packet) && <SeedStamp judged={packet} today={box.today} inColumn />
            }
            onSelect={() => showPacket(packet.packet.id)}
          />
        </List>
      )}
      <Button variant="secondary" className="mt-3" onClick={() => setOpen(true)}>
        {name ? 'Change the variety' : 'Say which variety'}
      </Button>
      {isOpen && (
        <VarietyDialog grown={grown} series={series} box={box} onClose={() => setOpen(false)} />
      )}
    </Card>
  );
}

function Notes({ grown }: { grown: Grown }) {
  const { notes } = grown.row;
  const [draft, setDraft] = useState<string | null>(null);
  const save = async (text: string) => {
    if (await saved('Note saved', setNotes(grown, text, 'Note'))) setDraft(null);
  };
  return (
    <Card title="Notes">
      {notes && <p className="mb-3">{notes}</p>}
      <Button variant="secondary" onClick={() => setDraft(notes ?? '')}>
        {notes ? 'Change the note' : 'Add a note'}
      </Button>
      <Dialog
        open={draft !== null}
        onClose={() => setDraft(null)}
        title="Notes"
        actions={<Button onClick={() => void save(draft ?? '')}>Save</Button>}
      >
        <TextField label="Note" value={draft ?? ''} onChange={(e) => setDraft(e.target.value)} />
      </Dialog>
    </Card>
  );
}

function Removal({ grown, series }: Omit<PartProps, 'bed'>) {
  const { leave } = usePlantingLinks();
  const [isAsking, setAsking] = useState(false);
  const { crop, status, row } = grown;
  const name = cropLabel(crop);
  const isLeftOut = isLeftOutOf(row);
  const remove = async (plantings: readonly Grown[], title: string) => {
    if (await saved(title, removePlantings(plantings, title))) leave(row.bedId);
  };
  return (
    <Card title="If it goes wrong">
      <p>
        {isLeftOut
          ? 'It stays on record as one that never went in. Deleting is for mistakes.'
          : 'A crop that failed stays in the history of the bed. Deleting is for mistakes.'}
      </p>
      <div className="mt-3 flex flex-col gap-3">
        {status === 'failed' ? (
          <Button
            variant="secondary"
            onClick={() =>
              void saved(
                `${name}: ${isLeftOut ? 'planned' : 'growing'} after all`,
                takeBack(name, { id: row.id, crop }),
              )
            }
          >
            {isLeftOut ? 'Plan it after all' : 'It is growing after all'}
          </Button>
        ) : (
          status !== 'cleared' && (
            <Button variant="secondary" onClick={() => setAsking(true)}>
              It failed
            </Button>
          )
        )}
        <Button variant="destructive" onClick={() => void remove([grown], `${name} deleted`)}>
          {series ? 'Delete this sowing' : 'Delete it'}
        </Button>
        {series && (
          <Button
            variant="destructive"
            onClick={() =>
              void remove(series.all, `${name}: all ${series.all.length} sowings deleted`)
            }
          >
            Delete all {series.all.length} sowings
          </Button>
        )}
      </div>
      {isAsking && <Failing grown={grown} onClose={() => setAsking(false)} />}
    </Card>
  );
}

/** Why it failed and roughly when. Its ground is free from then on. */
function Failing({ grown, onClose }: { grown: Grown; onClose: () => void }) {
  const today = useToday();
  const [isSaving, saveOnce] = useSaving();
  const { crop, row, planting } = grown;
  const causes = causesFor(crop, row, today);
  const whens = failedAnswers(today, planting);
  return (
    <FailedDialog
      title={`${cropLabel(crop)} failed`}
      causes={causes}
      whens={whens}
      first={whens[0]}
      today={today}
      problemOn={(date) => dateProblem(grown, 'clear', date, today)}
      isSaving={isSaving}
      onClose={onClose}
      onSave={({ when: { date, isRough }, causeId, note }) =>
        saveOnce(async () => {
          const title = `${cropLabel(crop)} failed`;
          const why = whyOf(causes, causeId, note);
          if (await saved(title, fail(title, { id: row.id, crop }, { date, isRough }, why))) {
            onClose();
            // What became of it stands at the top, with what could have its ground.
            window.scrollTo(0, 0);
          }
        })
      }
    />
  );
}

/** For one of which nobody has said why. Next year's choices go by it. */
function WhyNotice({ grown }: { grown: Grown }) {
  const today = useToday();
  const [isAsking, setAsking] = useState(false);
  const [causeId, setCauseId] = useState<string>();
  const { crop, row } = grown;
  const causes = causesFor(crop, row, row.actual.clear ?? today);
  const why = causeId ? whyOf(causes, causeId) : undefined;
  const save = async () => {
    const title = `${cropLabel(crop)}: noted what went wrong`;
    if (why && (await saved(title, sayWhy(title, row.id, why)))) setAsking(false);
  };
  return (
    <Notice title="What went wrong?" detail="It helps to know when you choose next year’s crops.">
      <Button variant="secondary" onClick={() => setAsking(true)}>
        Say why
      </Button>
      <Dialog
        open={isAsking}
        onClose={() => setAsking(false)}
        title={`${cropLabel(crop)} failed`}
        actions={
          <Button disabled={!why} onClick={() => void save()}>
            Save
          </Button>
        }
      >
        <ChipChoice
          label="What went wrong?"
          options={causes}
          value={causeId}
          onChange={setCauseId}
        />
      </Dialog>
    </Notice>
  );
}
