import { ClipboardList } from 'lucide-react';
import { useMemo } from 'react';
import { useNavigate } from 'react-router';
import { CropTile } from '@/art';
import { type Planted, seasonList, seasonsOf, type Wish } from '@/domain/grow-list/season';
import { amountWords, placedWords, varietyNameOf } from '@/domain/grow-list/words';
import { seasonAfter } from '@/domain/rotation';
import { titleOf } from '@/domain/schedule';
import { useHousehold, usePlanRows } from '@/services/plan';
import { Button } from '@/ui/Button';
import { Card, List, ListRow } from '@/ui/Card';
import { EmptyState, Loading } from '@/ui/EmptyState';
import { SketchIcon } from '@/ui/icons';
import { SegmentedControl } from '@/ui/SegmentedControl';
import { Split } from '@/ui/Split';
import { type Library, useLibrary } from '../data';
import { pathToChoose, pathToCrop, pathToDraft, pathToPlanting, pathToSketch } from '../paths';
import { CautionStamp } from './CautionStamp';
import { useKept } from './use-kept';

/** The season's list, as a view of Plan: what has no bed yet, and what is in one. */
export function GrowListView() {
  const library = useLibrary();
  return library ? <SeasonLists library={library} /> : <Loading />;
}

function SeasonLists({ library }: { library: Library }) {
  const { catalogue, frost, today } = library;
  const navigate = useNavigate();
  const { kept, keep } = useKept();
  const rows = usePlanRows();
  const lookup = useMemo(
    () => ({ crop: catalogue.crop, variety: catalogue.variety, frost, today }),
    [catalogue, frost, today],
  );
  const seasons = useMemo(() => rows && seasonsOf(rows, lookup), [rows, lookup]);
  const usual = seasonAfter(today);
  const season = seasons?.find((year) => `${year}` === kept.get('season')) ?? usual;
  const list = useMemo(() => rows && seasonList(rows, season, lookup), [rows, season, lookup]);
  if (!seasons || !list) return <Loading />;

  const { wishes, homeless, inBeds } = list;
  const hasUnplaced = wishes.length + homeless.length > 0;
  const isDrafted = wishes.some(({ item }) => item.place?.seasonYear === season);
  const addCrops = () => navigate(pathToChoose(season));
  const invitation = 'Add what you want to grow. You can sort out when and where later.';
  return (
    <div className="flex flex-col gap-4">
      {seasons.length > 1 && (
        <div className="max-w-2xl">
          <SegmentedControl
            label="Season"
            value={`${season}`}
            options={seasons.map((year) => ({ value: `${year}`, label: `${year}` }))}
            onChange={(year) => keep('season', year === `${usual}` ? '' : year)}
          />
        </div>
      )}
      {!hasUnplaced && inBeds.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title={`Nothing on the list for ${season} yet`}
          action={<Button onClick={addCrops}>Choose crops</Button>}
        >
          {invitation}
        </EmptyState>
      ) : (
        <Split
          first={
            <Card title="No bed yet">
              {hasUnplaced ? (
                <List label="No bed yet">
                  {homeless.map((planted) => (
                    <PlantedRow key={planted.row.id} planted={planted} library={library} />
                  ))}
                  {wishes.map((wish) => (
                    <WishRow key={wish.item.id} wish={wish} />
                  ))}
                </List>
              ) : (
                <p>{invitation}</p>
              )}
              <div className="mt-3 flex flex-col gap-3">
                {hasUnplaced && (
                  <Button block onClick={() => navigate(pathToDraft(season))}>
                    {isDrafted ? 'Open my draft' : 'Draft my plan'}
                  </Button>
                )}
                <Button
                  block
                  variant="secondary"
                  icon={SketchIcon}
                  onClick={() => navigate(pathToSketch(season))}
                >
                  Sketch on the plot
                </Button>
                <Button block variant="secondary" onClick={addCrops}>
                  Add crops
                </Button>
              </div>
            </Card>
          }
          second={
            inBeds.length > 0 && (
              <Card title="In a bed">
                <List label="In a bed">
                  {inBeds.map((planted) => (
                    <PlantedRow key={planted.row.id} planted={planted} library={library} />
                  ))}
                </List>
              </Card>
            )
          }
        />
      )}
    </div>
  );
}

function WishRow({ wish: { item, crop, variety, outlook, caution } }: { wish: Wish }) {
  const household = useHousehold();
  const navigate = useNavigate();
  return (
    <ListRow
      picture={<CropTile crop={crop} />}
      title={titleOf(crop, varietyNameOf(item, variety))}
      detail={
        <>
          {outlook.words}. {amountWords(crop, item, household)}
          {caution && (
            <span className="mt-1 block">
              <CautionStamp {...caution} />
            </span>
          )}
        </>
      }
      onSelect={() => navigate(pathToCrop(crop.id))}
    />
  );
}

function PlantedRow({
  planted: { row, crop, variety, bedName, sowings },
  library: { frost, today },
}: {
  planted: Planted;
  library: Library;
}) {
  const navigate = useNavigate();
  const words = placedWords(row, { crop, variety, frost, today });
  return (
    <ListRow
      picture={<CropTile crop={crop} />}
      title={titleOf(crop, varietyNameOf(row, variety))}
      detail={[
        bedName ? `${bedName}.` : (row.bedId || row.needsConfirm) && 'Its bed is gone.',
        words,
        sowings > 1 && `${sowings} sowings in all.`,
      ]
        .filter(Boolean)
        .join(' ')}
      onSelect={() => navigate(pathToPlanting(row.id))}
    />
  );
}
