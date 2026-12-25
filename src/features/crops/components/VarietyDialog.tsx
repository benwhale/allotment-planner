import { useNavigate } from 'react-router';
import { withVariety } from '@/data/crops';
import { problemById } from '@/data/problems';
import { useSetting } from '@/db';
import { bestTimes } from '@/domain/schedule';
import { isUsable, type Packet, stocksOf, varietyKey } from '@/domain/seeds';
import { isForBeds } from '@/domain/spacing';
import type { Crop, Variety } from '@/domain/types';
import { Button } from '@/ui/Button';
import { Tag } from '@/ui/Chip';
import { Dialog } from '@/ui/Dialog';
import { YearChart } from '@/ui/YearChart';
import type { Library } from '../data';
import { waysToGrow } from '../model/ways';
import { resistWords, roomFact } from '../model/words';
import { pathToNewPacket } from '../paths';
import { VarietySeeds } from './SeedsPart';
import { useGrowList } from './use-grow-list';

/** What sets one variety apart, with its own year. */
export function VarietyDialog({
  library,
  crop,
  variety,
  packets,
  onListed,
  onChooseBed,
  onChange,
  onClose,
}: {
  library: Library;
  crop: Crop;
  variety: Variety;
  /** What the seed box has of the crop. */
  packets: readonly Packet[];
  onListed: () => void;
  onChooseBed: () => void;
  /** Only for one that the user added. */
  onChange?: (() => void) | undefined;
  onClose: () => void;
}) {
  const { frost, today } = library;
  const navigate = useNavigate();
  const [way] = waysToGrow({ crop, variety }, frost, today);
  const times = bestTimes({ crop, variety }, frost, today)?.join(' ');
  const growList = useGrowList(library);
  const listed = growList?.inPlan(crop).items.find((item) => item.varietyId === variety.id);
  const add = async () => {
    if (await growList?.add(crop, variety)) onListed();
  };
  const key = varietyKey(crop, { varietyId: variety.id });
  const kept = packets.filter((from) => from.variety === key);
  // Trees and crowns go straight into the ground, and are nothing to keep in a box.
  const isWanting = stocksOf(crop)[0] !== 'plants' && !kept.some(isUsable);
  const unit = useSetting('lengthUnit') ?? 'm';
  const resists = resistWords(variety, (id) => problemById(id)?.name);
  const { spacing, height } = variety.overrides ?? {};
  const room = (spacing || height) && roomFact(withVariety(crop, variety), unit);
  return (
    <Dialog
      open
      onClose={onClose}
      title={variety.name}
      actions={
        <>
          {!listed && <Button onClick={() => void add()}>Add to grow list</Button>}
          {isForBeds(crop) && (
            <Button variant={listed ? 'primary' : 'secondary'} onClick={onChooseBed}>
              Choose a bed
            </Button>
          )}
          {isWanting && (
            <Button
              variant="secondary"
              onClick={() => navigate(pathToNewPacket(crop.id, variety.id))}
            >
              Add to seed box
            </Button>
          )}
          {onChange && (
            <Button variant="secondary" onClick={onChange}>
              Change or delete it
            </Button>
          )}
        </>
      }
    >
      <div className="flex flex-col gap-3">
        {(variety.type || variety.agm) && (
          <div className="flex flex-wrap gap-2">
            {variety.type && <Tag>{variety.type}</Tag>}
            {variety.agm && <Tag>RHS award</Tag>}
          </div>
        )}
        {listed && <p>It is on your grow list for {listed.seasonYear}.</p>}
        {kept.length > 0 && <VarietySeeds packets={kept} today={today} />}
        {times && <p>{times}</p>}
        {variety.notes && <p>{variety.notes}</p>}
        {resists && <p>{resists}</p>}
        {room && (
          <p>
            {room.title}. {room.detail}
          </p>
        )}
        {way && <YearChart bars={way.bars} today={today} />}
      </div>
    </Dialog>
  );
}
