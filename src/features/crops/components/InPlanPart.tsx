import { useNavigate } from 'react-router';
import { titleOf } from '@/domain/schedule';
import { isForBeds } from '@/domain/spacing';
import type { Crop, GrowItem } from '@/domain/types';
import { Button } from '@/ui/Button';
import { Card, List, ListRow } from '@/ui/Card';
import type { Library } from '../data';
import { type Placed, placedWords, varietyNameOf } from '../model/in-plan';
import { amountWords, saidOf, whenWords } from '../model/want';
import { type CropDialog, pathToPlanting } from '../paths';
import { CautionStamp } from './CautionStamp';
import { useGrowList } from './use-grow-list';

/**
 * What the plan has of a crop, and the ways into it: on the grow list, or straight into a bed.
 * Neither commits anyone to anything.
 */
export function InPlanPart({
  library,
  crop,
  onOpen,
}: {
  library: Library;
  crop: Crop;
  onOpen: (what: CropDialog) => void;
}) {
  const growList = useGrowList(library);
  if (!growList) return null;
  const { items, placed } = growList.inPlan(crop);
  return (
    <>
      {items.map((item) => (
        <Listed
          key={item.id}
          library={library}
          crop={crop}
          item={item}
          onOpen={onOpen}
          onTakeOff={() => void growList.takeOff(crop, [item])}
        />
      ))}
      {placed.length > 0 && <InBeds library={library} crop={crop} placed={placed} />}
      {items.length === 0 && (
        <div className="flex flex-col gap-3">
          <Button
            block
            variant={placed.length > 0 ? 'secondary' : 'primary'}
            onClick={() => void growList.add(crop)}
          >
            Add to grow list
          </Button>
          {isForBeds(crop) && (
            <Button block variant="secondary" onClick={() => onOpen({ do: 'plant' })}>
              Choose a bed
            </Button>
          )}
          <p>
            {isForBeds(crop)
              ? 'Either way it is only a plan, until you tick that it is started.'
              : 'It is only a wish. A tree stands on the plot itself and needs no bed.'}
          </p>
        </div>
      )}
    </>
  );
}

function Listed({
  library: { catalogue, frost, today },
  crop,
  item,
  onOpen,
  onTakeOff,
}: {
  library: Library;
  crop: Crop;
  item: GrowItem;
  onOpen: (what: CropDialog) => void;
  onTakeOff: () => void;
}) {
  const variety = catalogue.variety(crop.id, item.varietyId);
  const { outlook, caution } = saidOf(item, { crop, variety }, { frost, today });
  const name = varietyNameOf(item, variety);
  return (
    <Card title={`On your grow list for ${item.seasonYear}`}>
      <div className="flex flex-col gap-3">
        <p>
          {name && `${titleOf(crop, name)}. `}
          {whenWords(crop, outlook, today)} {amountWords(crop, item)}
        </p>
        {caution && <CautionStamp {...caution} />}
        {isForBeds(crop) && (
          <Button block onClick={() => onOpen({ do: 'plant', item: item.id })}>
            Choose a bed
          </Button>
        )}
        <Button block variant="secondary" onClick={() => onOpen({ do: 'want', item: item.id })}>
          When and how much
        </Button>
        <Button variant="quiet" className="-ml-4 self-start" onClick={onTakeOff}>
          Take it off the list
        </Button>
      </div>
    </Card>
  );
}

function InBeds({
  library: { catalogue, frost, today },
  crop,
  placed,
}: {
  library: Library;
  crop: Crop;
  placed: readonly Placed[];
}) {
  const navigate = useNavigate();
  return (
    <Card title="On your plot">
      <List label="On your plot">
        {placed.map(({ row, bedName }) => {
          const variety = catalogue.variety(crop.id, row.varietyId);
          return (
            <ListRow
              key={row.id}
              title={bedName ?? 'No bed yet'}
              detail={placedWords(row, { crop, variety, frost, today })}
              onSelect={() => navigate(pathToPlanting(row.id))}
            />
          );
        })}
      </List>
    </Card>
  );
}
