import { useEffect, useMemo } from 'react';
import { useLocation, useSearchParams } from 'react-router';
import type { SheetProps } from '@/app/extensions';
import { useRow, useRows } from '@/db';
import { datesFromText, datesToText } from '@/domain/grow-list/dates-text';
import { amongOf } from '@/domain/sharing';
import { useMapStore } from '@/map';
import { Loading } from '@/ui/EmptyState';
import { useGrowing, usePacketBox, usePlantings, useRecords } from '../data';
import { type Grown, placeIn } from '../model/grown';
import { besides, isPlan } from '../model/mix';
import { amongFor, plannedWith } from '../model/plan';
import type { Subject } from '../model/subject';
import { AmongPicker } from './AmongPicker';
import { CropPicker, type Picked } from './CropPicker';
import { PlannedHere } from './PlannedHere';
import { PlantForm } from './PlantForm';
import { SpaceForm } from './SpaceForm';
import { useBest } from './use-best';

/**
 * Plans something for a bed: first which crop, then everything else on one screen. The address
 * holds what is known, so that other screens can open the form filled in:
 *
 *   #/plot/bed/<id>?do=plant&crop=leek&variety=musselburgh
 *   #/plot/bed/<id>?do=plant&crop=leek&packet=<id>      from a packet in the seed box
 *   #/plot/bed/<id>?do=plant&crop=leek&method=plants    to be started in this way
 *   #/plot/bed/<id>?do=plant&crop=leek&dates=<dates>    with these dates (`datesToText`)
 *   #/plot/bed/<id>?do=plant&crop=leek&item=<id>        a crop on the grow list
 *   #/plot/bed/<id>?do=plant&crop=leek&planting=<id>    a plan to change, or to move to this bed. Or
 *                                                       what has been started, to move here
 *   #/plot/bed/<id>?do=plant&done=today                 to write down what was sown or planted today
 *   #/plot/bed/<id>?do=plant&with=<id>                  something to grow among a planting
 *   #/plot/bed/<id>?do=plant&space=<id>                 where in the bed a planting stands
 */
export function PlantAction({ target, onDone }: SheetProps & { onDone: () => void }) {
  const [params, setParams] = useSearchParams();
  const { state } = useLocation();
  const bed = useRow('beds', target.id);
  const all = usePlantings();
  const growing = useGrowing();
  const records = useRecords();
  const items = useRows('growItems');
  const box = usePacketBox();
  const planned = useMemo(() => planOf(params.get('planting'), all), [params, all]);
  const plannedBed = useRow('beds', planned?.[0]?.row.bedId ?? undefined);
  const plan = useMemo(
    () => planned && { plantings: planned, bed: plannedBed ?? null },
    [planned, plannedBed],
  );
  const place = useMemo(() => {
    // A plan that is moved or changed is not in its own way.
    const others = all && besides(planned ?? [], all);
    return bed && others && growing ? placeIn(bed, others, growing) : undefined;
  }, [bed, all, planned, growing]);
  const hostId = params.get('with');
  const among = useMemo(() => {
    if (!bed || !all) return undefined;
    if (planned) return amongFor(planned, bed, all);
    const host = all.find(({ row }) => row.id === hostId && row.bedId === bed.id);
    return host && amongOf(host, all);
  }, [bed, all, planned, hostId]);

  // What is to be written down, or to share the ground of another crop, is no choice of the best one.
  const isAsked = !params.has('crop') && !params.has('done') && !hostId && !params.has('planting');
  const best = useBest(target.id, { isAsked });

  // The bed stays in sight above the sheet, which grows to make room for the choices. They are still
  // here while the sheet slides away, when the bed is not selected any more.
  const shape = bed?.shape;
  const isSelected = useMapStore((s) => s.selection?.id === target.id);
  const covered = useMapStore((s) => s.insets.bottom);
  // biome-ignore lint/correctness/useExhaustiveDependencies: moves the map again as the sheet grows
  useEffect(() => {
    if (shape && isSelected) useMapStore.getState().reveal(shape, { zoom: true });
  }, [shape, isSelected, covered]);

  const isLoading =
    !all || !place || !growing || !records || !items || !box || plannedBed === undefined;
  if (!bed || isLoading) return <Loading />;
  if (planned?.length === 0) {
    return <p>It is not on the plot any more, or it is over.</p>;
  }
  const [started] = planned?.filter((g) => !isPlan(g)) ?? [];
  if (started) {
    if (started.row.bedId === bed.id) return <p>It is in this bed already.</p>;
    const { id } = started.row;
    return (
      <SpaceForm key={id} grown={started} bed={bed} from={plannedBed} all={all} onSaved={onDone} />
    );
  }

  const spaceFor = params.get('space');
  if (spaceFor) {
    const grown = all.find(({ row }) => row.id === spaceFor && row.bedId === bed.id);
    if (!grown) return <p>It is not in this bed any more.</p>;
    return <SpaceForm key={spaceFor} grown={grown} bed={bed} all={all} onSaved={onDone} />;
  }

  const isDone = params.has('done') && !planned;
  const choose = (next: Picked | null) => {
    const to = new URLSearchParams(params);
    const like = next?.suggested;
    const chosen = {
      crop: next?.crop.id,
      variety: like ? like.variety?.id : next?.varietyId,
      item: next?.item?.id,
      packet: like?.packet?.id,
      method: like?.methodId,
      dates: like && datesToText(like.dated),
    };
    for (const [key, value] of Object.entries(chosen)) {
      if (value) to.set(key, value);
      else to.delete(key);
    }
    // The sheet keeps its place in the history in the state.
    setParams(to, { replace: true, state });
  };
  const crop = planned?.[0]?.crop ?? growing.catalogue.crop(params.get('crop') ?? '');
  if (!crop) {
    if (isAsked && !best) return <Loading />;
    const picker = (
      <CropPicker
        bedId={bed.id}
        catalogue={growing.catalogue}
        items={items}
        place={place}
        records={records}
        best={best}
        isDone={isDone}
        onPick={choose}
      />
    );
    if (isDone) {
      const here = all.filter(({ row }) => row.bedId === bed.id);
      return (
        <div className="flex flex-col gap-4">
          <PlannedHere all={here} onDone={onDone} />
          {picker}
        </div>
      );
    }
    if (!among) return picker;
    return (
      <AmongPicker {...{ among, bed, place, records, items }} onSaved={onDone}>
        {picker}
      </AmongPicker>
    );
  }
  const subject: Subject = {
    crop,
    varietyId: params.get('variety') ?? undefined,
    packetId: params.get('packet') ?? undefined,
    method: crop.methods.find(({ id }) => id === params.get('method')),
    dates: datesFromText(params.get('dates')),
    item: items.find(({ id, cropId }) => id === params.get('item') && cropId === crop.id),
    household: growing.household,
    plan,
    isDone,
    sharers: among && { among },
  };
  return (
    <PlantForm
      key={crop.id}
      bed={bed}
      subject={subject}
      place={place}
      all={all}
      records={records}
      items={items}
      box={box}
      at={params.get('at') === 'support' ? 'support' : undefined}
      onChangeCrop={() => choose(null)}
      onSaved={onDone}
    />
  );
}

/**
 * A planting with its repeat sowings, as far as they are only planned. One that has been started is by
 * itself, and there is none once it is over. Undefined for a new one.
 */
function planOf(id: string | null, all: readonly Grown[] | undefined): Grown[] | undefined {
  if (!id || !all) return undefined;
  const planting = all.find((g) => g.row.id === id);
  if (!planting || planting.status === 'cleared' || planting.status === 'failed') return [];
  return isPlan(planting) ? plannedWith(planting, all) : [planting];
}
