import { Check, Plus, Search } from 'lucide-react';
import { useDeferredValue, useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { CropTile } from '@/art';
import { titleOf } from '@/domain/schedule';
import type { Packet } from '@/domain/seeds';
import type { ISODate } from '@/domain/types';
import { Button, IconButton } from '@/ui/Button';
import { Card, List, ListRow } from '@/ui/Card';
import { Tag } from '@/ui/Chip';
import { EmptyState, Loading } from '@/ui/EmptyState';
import { SearchField } from '@/ui/Fields';
import { SeedStamp } from '@/ui/SeedStamp';
import { SegmentedControl } from '@/ui/SegmentedControl';
import { type Library, useLibrary, usePackets } from '../data';
import { bedsWords } from '../model/in-plan';
import {
  bestPacket,
  cropGroups,
  type Entry,
  type Show,
  showFrom,
  showsOf,
  whenWords,
} from '../model/list';
import { pathToCrop, pathToNewCrop } from '../paths';
import { type GrowList, useGrowList } from './use-grow-list';
import { useKept } from './use-kept';

/** The crop library, as a view of Plan. What it shows is kept in the address, for the way back. */
export function CropsView() {
  const library = useLibrary();
  return library ? <Crops library={library} /> : <Loading />;
}

function Crops({ library }: { library: Library }) {
  const growList = useGrowList(library);
  const packets = usePackets(library);
  if (growList === undefined || !packets) return <Loading />;
  return <CropList library={library} growList={growList} packets={packets} />;
}

function CropList({
  library: { catalogue, frost, today },
  growList,
  packets,
}: {
  library: Library;
  growList: GrowList | null;
  packets: readonly Packet[];
}) {
  const navigate = useNavigate();
  const { kept, keep } = useKept();
  const [search, setSearch] = useState(kept.get('q') ?? '');
  const show = showFrom(kept.get('show'), catalogue);
  const type = (text: string) => {
    setSearch(text);
    keep('q', text);
  };

  const shown = useDeferredValue(search);
  const groups = useMemo(
    () => cropGroups(catalogue, { show, search: shown }, frost, today),
    [catalogue, show, shown, frost, today],
  );
  const name = shown.trim();
  return (
    <div className="flex flex-col gap-4">
      <div className="flex max-w-2xl flex-col gap-[inherit]">
        <SearchField label="Find a crop or variety" value={search} onChange={type} />
        {!name && (
          <SegmentedControl<Show>
            label="Kind of crop"
            value={show}
            options={showsOf(catalogue)}
            onChange={(next) => keep('show', next === 'all' ? '' : next)}
          />
        )}
      </div>
      {groups.length === 0 ? (
        <EmptyState
          icon={Search}
          title={name ? `Nothing matches “${name}”` : 'Nothing to start just now'}
          action={
            name && (
              <Button onClick={() => navigate(pathToNewCrop(name))}>Add it as your own crop</Button>
            )
          }
        >
          {name
            ? 'Try part of the name, or add it from what the seed packet says.'
            : 'Look through all the crops to see when each one starts.'}
        </EmptyState>
      ) : (
        <>
          {groups.map(({ title, entries }) => (
            <Card key={title} title={title}>
              <List label={title} isLong>
                {entries.map((entry) => {
                  const { crop, variety } = entry;
                  return (
                    <ListRow
                      key={`${crop.id} ${variety?.id ?? ''}`}
                      picture={<CropTile crop={crop} />}
                      title={titleOf(crop, variety?.name)}
                      detail={
                        <>
                          {whenWords(entry, today)}
                          <InBox packets={packets} entry={entry} today={today} />
                        </>
                      }
                      onSelect={() => navigate(pathToCrop(crop.id, { variety: variety?.id }))}
                      action={growList && <InPlan growList={growList} entry={entry} />}
                    />
                  );
                })}
              </List>
            </Card>
          ))}
          <Button
            variant="secondary"
            className="self-start"
            onClick={() => navigate(pathToNewCrop(name))}
          >
            Add your own crop
          </Button>
        </>
      )}
    </div>
  );
}

/** Whether there is seed for it, and how good the best of it still is. */
function InBox({
  packets,
  entry: { crop, variety },
  today,
}: {
  packets: readonly Packet[];
  entry: Pick<Entry, 'crop' | 'variety'>;
  today: ISODate;
}) {
  const best = bestPacket(packets, crop.id, variety?.id);
  if (!best) return null;
  return (
    <span className="mt-1 flex flex-wrap items-center gap-2 font-semibold text-ink">
      You have {best.stock}
      <SeedStamp judged={best} today={today} />
    </span>
  );
}

/** Puts a crop on the grow list or takes it off again, or says which bed it is in. */
function InPlan({
  growList: { inPlan, add, takeOff },
  entry: { crop, variety },
}: {
  growList: GrowList;
  entry: Pick<Entry, 'crop' | 'variety'>;
}) {
  const { items, placed, trees } = inPlan(crop);
  const isIt = ({ varietyId }: { varietyId?: string | undefined }) =>
    !variety || varietyId === variety.id;
  const listed = items.filter(isIt);
  // Which variety a tree bears is not on record.
  const beds = bedsWords([...placed.filter(({ row }) => isIt(row)), ...(variety ? [] : trees)]);
  if (listed.length === 0 && beds) return <Tag>{beds}</Tag>;
  const isListed = listed.length > 0;
  return (
    <IconButton
      raised
      icon={isListed ? Check : Plus}
      pressed={isListed}
      label={`${titleOf(crop, variety?.name)} on your grow list`}
      onClick={() => void (isListed ? takeOff(crop, listed) : add(crop, variety))}
    />
  );
}
