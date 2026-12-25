import { useMemo } from 'react';
import { useNavigate } from 'react-router';
import { nextSeason, outlookFor } from '@/domain/grow-list';
import {
  type BedChoice,
  bedsFor,
  isSameSeries,
  type Wanted,
  wantedBy,
} from '@/domain/grow-list/beds';
import { groundWords } from '@/domain/grow-list/words';
import { cropNoun } from '@/domain/schedule';
import { cropFrom, stockIn } from '@/domain/seeds';
import type { Crop, CropMethod, GrowItem, Planting, SeedPacket, Variety } from '@/domain/types';
import { usePlotRecords } from '@/services/plan';
import { BedChoices } from '@/ui/BedChoices';
import { Button } from '@/ui/Button';
import { Dialog } from '@/ui/Dialog';
import { Loading } from '@/ui/EmptyState';
import { SketchIcon } from '@/ui/icons';
import type { Library } from '../data';
import { pathToPlant, pathToSketch } from '../paths';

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
  const records = usePlotRecords(catalogue);
  // What the plan or the list says of when and how comes first.
  const way = moving || item?.start || item?.methodId ? undefined : method;
  // With only the ways of growing it that start from the packet, or with the one that is settled.
  const from = useMemo(() => {
    if (way) return { ...crop, methods: [way] };
    return packet ? cropFrom({ crop, stock: stockIn(packet, crop) }) : crop;
  }, [crop, way, packet]);
  const wanted = useMemo((): Wanted => {
    const wish = moving ? wantedBy(moving, crop) : item;
    const season = () => nextSeason({ crop: from, variety }, frost, today);
    if (!wish) return { crop: from, variety, seasonYear: season() };
    const { start, methodId, seasonYear, varietyId } = wish;
    return {
      crop: from,
      variety: catalogue.variety(crop.id, varietyId) ?? (moving ? undefined : variety),
      start,
      methodId: from.methods.find(({ id }) => id === methodId)?.id,
      seasonYear,
      ...('plants' in wish && { plants: wish.plants, layout: wish.layout }),
    };
  }, [catalogue, crop, from, variety, item, moving, frost, today]);
  const beds = useMemo(() => {
    if (!records) return undefined;
    // It and its repeat sowings make way for themselves.
    const plantings = records.plantings.filter((row) => !moving || !isSameSeries(row, moving));
    return bedsFor(wanted, { ...records, plantings }, frost, today).filter(
      ({ bed }) => bed.id !== moving?.bedId,
    );
  }, [records, wanted, moving, frost, today]);
  const outlook = useMemo(() => outlookFor(wanted, wanted, frost, today), [wanted, frost, today]);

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
  const chooseOnPlot = () => {
    const first = moving
      ? { plan: moving.id }
      : item
        ? { item: item.id }
        : { crop: crop.id, variety: variety?.id };
    navigate(pathToSketch(wanted.seasonYear, first), { replace: true });
  };
  // One that has lost its bed has nowhere to move from.
  const isMove = Boolean(moving?.bedId);
  return (
    <Dialog
      open
      onClose={onClose}
      title={`Where will the ${cropNoun(crop)} ${isMove ? 'move to' : 'go'}?`}
      actions={
        beds?.length === 0 && (
          <Button onClick={() => navigate('/plot', { replace: true })}>Go to the plot</Button>
        )
      }
    >
      {!beds ? (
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
            {outlook.words}. {groundWords(crop, outlook, today)}
          </p>
          {/* The sketch knows nothing of packets, and would plan the crop as if there were none. */}
          {!packet && (
            <Button block variant="secondary" icon={SketchIcon} onClick={chooseOnPlot}>
              Choose on the plot
            </Button>
          )}
          <BedChoices choices={beds} onPick={plantIn} />
        </div>
      )}
    </Dialog>
  );
}
