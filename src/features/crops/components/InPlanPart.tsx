import { useNavigate } from 'react-router';
import {
  amountWords,
  placedWords,
  saidOf,
  varietyNameOf,
  whenWords,
} from '@/domain/grow-list/words';
import { isPerennial, titleOf } from '@/domain/schedule';
import { isForBeds } from '@/domain/spacing';
import type { Crop, GrowItem } from '@/domain/types';
import { useHousehold } from '@/services/plan';
import { Button } from '@/ui/Button';
import { Card, List, ListRow } from '@/ui/Card';
import type { Library } from '../data';
import type { InPlan } from '../model/in-plan';
import { type CropDialog, pathToPlanting, pathToTree } from '../paths';
import { CautionStamp } from './CautionStamp';
import type { GrowList } from './use-grow-list';

/**
 * What the plan has of a crop, and the ways into it: on the grow list, or straight into a bed.
 * Neither commits anyone to anything.
 */
export function InPlanPart({
  library,
  crop,
  growList,
  onOpen,
}: {
  library: Library;
  crop: Crop;
  growList: GrowList;
  onOpen: (what: CropDialog) => void;
}) {
  const inPlan = growList.inPlan(crop);
  const { placed, trees } = inPlan;
  const listed = [...inPlan.over, ...inPlan.items];
  const isGrown = placed.length + trees.length > 0;
  const canHaveMore = isForBeds(crop) && !isPerennial(crop) && listed.length + placed.length > 0;
  return (
    <>
      {listed.map((item) => (
        <Listed
          key={item.id}
          library={library}
          crop={crop}
          item={item}
          onOpen={onOpen}
          onTakeOff={() => void growList.takeOff(crop, [item])}
        />
      ))}
      {isGrown && <OnPlot library={library} crop={crop} inPlan={inPlan} />}
      {canHaveMore && (
        <div className="flex flex-col gap-3">
          <Button block variant="secondary" onClick={() => onOpen({ do: 'another' })}>
            Add another lot
          </Button>
          <p>For an early and a late one, or for more than one bed.</p>
        </div>
      )}
      {listed.length === 0 && (
        <div className="flex flex-col gap-3">
          {!canHaveMore && (
            <Button
              block
              variant={isGrown ? 'secondary' : 'primary'}
              onClick={() => void growList.add(crop)}
            >
              Add to grow list
            </Button>
          )}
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
  const household = useHousehold();
  const variety = catalogue.variety(crop.id, item.varietyId);
  const { outlook, caution } = saidOf(item, { crop, variety }, { frost, today });
  const name = varietyNameOf(item, variety);
  return (
    <Card title={`On your grow list for ${item.seasonYear}`}>
      <div className="flex flex-col gap-3">
        <p>
          {name && `${titleOf(crop, name)}. `}
          {whenWords(crop, outlook, today)} {amountWords(crop, item, household)}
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

function OnPlot({
  library: { catalogue, frost, today },
  crop,
  inPlan: { placed, trees },
}: {
  library: Library;
  crop: Crop;
  inPlan: InPlan;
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
        {trees.map(({ tree, bedName }) => (
          <ListRow
            key={tree.id}
            title={tree.name}
            detail={bedName ? `Growing now, in ${bedName}.` : 'Growing now.'}
            onSelect={() => navigate(pathToTree(tree.id))}
          />
        ))}
      </List>
    </Card>
  );
}
