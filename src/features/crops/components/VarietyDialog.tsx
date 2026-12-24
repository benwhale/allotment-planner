import { withVariety } from '@/data/crops';
import { problemById } from '@/data/problems';
import { useSetting } from '@/db';
import type { Crop, Variety } from '@/domain/types';
import { Button } from '@/ui/Button';
import { Tag } from '@/ui/Chip';
import { Dialog } from '@/ui/Dialog';
import { YearChart } from '@/ui/YearChart';
import type { Library } from '../data';
import { waysToGrow } from '../model/ways';
import { resistWords, roomFact } from '../model/words';

/** What sets one variety apart, with its own year. */
export function VarietyDialog({
  library: { frost, today },
  crop,
  variety,
  onPlant,
  onChange,
  onClose,
}: {
  library: Library;
  crop: Crop;
  variety: Variety;
  onPlant: () => void;
  /** Only for one that the user added. */
  onChange?: (() => void) | undefined;
  onClose: () => void;
}) {
  const [way] = waysToGrow({ crop, variety }, frost, today);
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
          <Button onClick={onPlant}>Plant it</Button>
          {onChange && (
            <Button variant="secondary" onClick={onChange}>
              Change or delete it
            </Button>
          )}
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap gap-2">
          {variety.type && <Tag>{variety.type}</Tag>}
          {variety.agm && <Tag>RHS award</Tag>}
        </div>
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
