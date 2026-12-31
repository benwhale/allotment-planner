import { useMemo } from 'react';
import { useNavigate } from 'react-router';
import { saved } from '@/app/shell';
import { usePlot } from '@/db';
import { nextSeason, outlookFor } from '@/domain/grow-list';
import { type BedChoice, bedsFor } from '@/domain/grow-list/beds';
import { standsInBed, type Wanted, wantedFor, wantedToMove } from '@/domain/grow-list/wanted';
import { groundWords } from '@/domain/grow-list/words';
import { capital } from '@/domain/reasons';
import { cropNoun, firstStage } from '@/domain/schedule';
import { cropFrom, stockIn } from '@/domain/seeds';
import { usualLayout } from '@/domain/spacing';
import type { Crop, CropMethod, GrowItem, Planting, SeedPacket, Variety } from '@/domain/types';
import { usePlotRecords } from '@/services/plan';
import { useUsualWarmth } from '@/services/weather';
import { BedChoices } from '@/ui/BedChoices';
import { Button } from '@/ui/Button';
import { Dialog } from '@/ui/Dialog';
import { Loading } from '@/ui/EmptyState';
import { SketchIcon } from '@/ui/icons';
import type { Library } from '../data';
import { isMany } from '../model/words';
import { pathToPlant, pathToPlanting, pathToSketch } from '../paths';
import { planInPots } from '../writes';

/**
 * Which bed a crop goes in, at the time that the grow list says or else at the best one. The beds
 * that suit it best come first, each with its reasons. It leads to the bed's planting form, where
 * everything can still be changed.
 */
export function BedChooser({
  library,
  crop,
  variety,
  item,
  packet,
  method,
  moving,
  onClose,
}: {
  library: Library;
  crop: Crop;
  /** The one that was picked, for a crop whose variety the list leaves open. */
  variety: Variety | undefined;
  /** What the grow list says about it. */
  item: GrowItem | null;
  /** The packet in the seed box that it is started from, where it was chosen there. */
  packet: SeedPacket | null;
  /** How it is started, where that was settled along with the packet. */
  method: CropMethod | undefined;
  /** It is planned for a bed already, and goes to another one. */
  moving: Planting | null;
  onClose: () => void;
}) {
  const { catalogue, frost, today } = library;
  const navigate = useNavigate();
  const plot = usePlot();
  const warmth = useUsualWarmth();
  const records = usePlotRecords(catalogue);
  // What the plan or the list says of when and how comes first.
  const way = moving || item?.start || item?.methodId ? undefined : method;
  // With only the ways of growing it that start from the packet, or with the one that is settled.
  const from = useMemo(() => {
    if (way) return { ...crop, methods: [way] };
    return packet ? cropFrom({ crop, stock: stockIn(packet, crop) }) : crop;
  }, [crop, way, packet]);
  const wanted = useMemo((): Wanted | undefined => {
    if (moving) return records && wantedToMove(moving, records, today);
    if (!item) {
      const choice = { crop: from, variety };
      return { ...choice, seasonYear: nextSeason(choice, frost, today) };
    }
    const listed = catalogue.variety(crop.id, item.varietyId);
    const wish = wantedFor(item, { crop: from, variety: listed ?? variety }, plot?.household);
    // The list can name a way that does not start from this packet.
    return { ...wish, methodId: from.methods.find(({ id }) => id === wish.methodId)?.id };
  }, [catalogue, records, plot?.household, crop, from, variety, item, moving, frost, today]);
  const beds = useMemo(() => {
    if (!records || !wanted) return undefined;
    const all = bedsFor(wanted, records, frost, today, warmth);
    return all.filter(({ bed }) => bed.id !== moving?.bedId);
  }, [records, wanted, moving, frost, today, warmth]);
  const outlook = useMemo(
    () => wanted && outlookFor(wanted, wanted, frost, today),
    [wanted, frost, today],
  );

  // In place of this question, so that Back from the bed leads to the page of the crop.
  const plantIn = ({ bed }: BedChoice) =>
    navigate(
      pathToPlant(bed.id, crop.id, {
        variety: moving ? undefined : variety?.id,
        item: item?.id,
        packet: packet?.id,
        method: way?.id,
        planting: moving?.id,
      }),
      { replace: true },
    );
  const chooseOnPlot = (season: number) => {
    const first = moving
      ? { plan: moving.id }
      : item
        ? { item: item.id }
        : { crop: crop.id, variety: variety?.id };
    navigate(pathToSketch(season, first), { replace: true });
  };
  // Repeat sowings get their places in a bed all at once.
  const canWait =
    outlook && firstStage(outlook.method) === 'sowIndoors' && !moving && !item?.succession;
  const planInPotsFirst = async () => {
    if (!plot || !outlook) return;
    const { method, plan, seasonYear } = outlook;
    const isNamed = item && (item.varietyId ?? item.varietyName) !== undefined;
    const named = isNamed ? item : { varietyId: variety?.id, varietyName: variety?.name };
    const title = `${capital(cropNoun(crop))} planned, with no bed yet`;
    const row = {
      plotId: plot.id,
      cropId: crop.id,
      varietyId: named.varietyId,
      varietyName: named.varietyName,
      seedPacketId: packet?.id ?? item?.seedPacketId,
      methodId: method.id,
      growItemId: item?.id,
      layout: usualLayout(crop),
      seasonYear,
      plan,
    };
    let id = '';
    const write = planInPots(row, title).then((done) => {
      id = done.id;
      return done.historyId;
    });
    if (await saved(title, write)) navigate(pathToPlanting(id), { replace: true });
  };
  // One that has lost its bed has nowhere to move from.
  const isMove = Boolean(moving?.bedId);
  const isStanding = Boolean(moving && records && standsInBed(moving, records, { frost, today }));
  return (
    <Dialog
      open
      onClose={onClose}
      title={
        isStanding
          ? `Which bed ${isMany(crop) ? 'are' : 'is'} the ${cropNoun(crop)} in?`
          : `Where will the ${cropNoun(crop)} ${isMove ? 'move to' : 'go'}?`
      }
      actions={
        beds?.length === 0 && (
          <Button onClick={() => navigate('/plot', { replace: true })}>Go to the plot</Button>
        )
      }
    >
      {!beds || !wanted || !outlook ? (
        <Loading />
      ) : beds.length === 0 ? (
        <p>
          {isMove
            ? 'There is no other bed on your plot yet. Draw one first.'
            : 'There are no beds on your plot yet. Draw one first.'}
        </p>
      ) : (
        <div className="flex flex-col gap-4">
          <p>
            {isStanding
              ? 'This puts a slip right, as if that had been the bed from the start. After digging a crop up to move it, clear it here instead, and plant it there as “Growing now”.'
              : wanted.actual
                ? 'What has been done so far stays noted, and its dates do too.'
                : `${outlook.words}. ${groundWords(crop, outlook, today)}`}
          </p>
          {/* The sketch knows nothing of packets, and would plan the crop as if there were none. */}
          {!packet && !wanted.actual && (
            <Button
              block
              variant="secondary"
              icon={SketchIcon}
              onClick={() => chooseOnPlot(wanted.seasonYear)}
            >
              Choose on the plot
            </Button>
          )}
          <BedChoices choices={beds} onPick={plantIn} />
          {canWait && (
            <div className="flex flex-col gap-3 border-t-(length:--stroke) border-rule pt-3">
              <p>It starts in pots, so the bed can wait until it is planted out.</p>
              <Button block variant="secondary" onClick={() => void planInPotsFirst()}>
                Plan it without a bed
              </Button>
            </div>
          )}
        </div>
      )}
    </Dialog>
  );
}
