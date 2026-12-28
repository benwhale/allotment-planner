import { RotateCcw } from 'lucide-react';
import { type ReactNode, useMemo, useState } from 'react';
import type { Catalogue } from '@/data/crops';
import { yearOf } from '@/domain/dates';
import { describeReasons } from '@/domain/reasons';
import { type RotationCheck, rotationTitle } from '@/domain/rotation';
import { startWords, titleOf } from '@/domain/schedule';
import { type BedSuggestion, dateWords } from '@/domain/suggest';
import type { Crop, GrowItem } from '@/domain/types';
import { List, ListRow } from '@/ui/Card';
import { SearchField } from '@/ui/Fields';
import { SegmentedControl } from '@/ui/SegmentedControl';
import { Stamp } from '@/ui/Stamp';
import { historyOf, type Records } from '../model/advice';
import {
  type CropOption,
  cropOptions,
  type ListedOption,
  listedAmong,
  listedOptions,
} from '../model/choices';
import type { Place } from '../model/propose';

type Kind = 'all' | Crop['category'];
const KINDS: readonly { value: Kind; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'veg', label: 'Vegetables' },
  { value: 'fruit', label: 'Fruit' },
  { value: 'herb', label: 'Herbs' },
  { value: 'flower', label: 'Flowers' },
  { value: 'green-manure', label: 'Green manures' },
];

/** With more crops than this, it helps to see one kind at a time. */
const MANY = 24;

/** A crop from the library, or one that is on the grow list. */
export interface Picked {
  crop: Crop;
  varietyId?: string | undefined;
  item?: GrowItem | undefined;
  /** For one that was suggested, so that the form opens with what the suggestion said. */
  suggested?: BedSuggestion | undefined;
}

const NONE: readonly BedSuggestion[] = [];

/**
 * What to put in this bed: first what does best there, then what is on the grow list, and then what can
 * be started now.
 */
export function CropPicker({
  bedId,
  catalogue,
  items,
  place,
  records,
  best = NONE,
  isDone = false,
  onPick,
}: {
  bedId: string;
  catalogue: Catalogue;
  items: readonly GrowItem[];
  place: Place;
  records: Records;
  /** The first of the suggestions for the bed. */
  best?: readonly BedSuggestion[];
  /** It was sown or planted already, and is only written down. */
  isDone?: boolean;
  onPick: (picked: Picked) => void;
}) {
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState<Kind>('all');
  const { frost, today } = place;
  const past = useMemo(
    // Long enough for whatever is sown this year or next.
    () => historyOf(bedId, records, yearOf(today) + 2),
    [bedId, records, today],
  );
  const options = useMemo(
    () => cropOptions(catalogue.crops, query, { frost, today, ...past }),
    [catalogue, query, frost, today, past],
  );
  const listed = useMemo(
    () => listedOptions(items, records.plantings, catalogue, { frost, today, ...past }),
    [items, records, catalogue, frost, today, past],
  );
  const isSearch = query.trim() !== '';
  const kinds = KINDS.filter(
    ({ value }) => value === 'all' || catalogue.crops.some((c) => c.category === value),
  );
  // What is suggested is not said again below, where its dates would be those of any bed.
  const isBest = (cropId: string, itemId?: string) =>
    !isSearch && best.some((one) => one.cropId === cropId && one.item?.id === itemId);
  const isOfKind = ({ crop }: { crop: Crop }) =>
    isSearch || kind === 'all' || crop.category === kind;
  const shown = options.filter((one) => isOfKind(one) && !isBest(one.crop.id));
  const mine = isSearch
    ? listedAmong(listed, shown, query)
    : listed.filter((one) => isOfKind(one) && !isBest(one.crop.id, one.item.id));
  const rows = (some: readonly CropOption[]) =>
    some.map((option) => {
      const { crop, variety, rotation } = option;
      return (
        <CropRow
          key={crop.id}
          title={titleOf(crop, variety?.name)}
          words={startWords(crop, option, today)}
          rotation={rotation}
          onSelect={() => onPick({ crop, varietyId: variety?.id })}
        />
      );
    });
  const fromList = (some: readonly ListedOption[]) => (
    <Group title="From your grow list">
      {some.map(({ item, crop, variety, words, rotation }) => (
        <CropRow
          key={item.id}
          title={titleOf(crop, variety?.name ?? item.varietyName)}
          words={words}
          rotation={rotation}
          onSelect={() => onPick({ crop, item })}
        />
      ))}
    </Group>
  );

  return (
    <div className="flex flex-col gap-4">
      <SearchField label="Find a crop or variety" value={query} onChange={setQuery} />
      {!isSearch && catalogue.crops.length > MANY && (
        <SegmentedControl label="Kind of crop" value={kind} options={kinds} onChange={setKind} />
      )}
      {isSearch ? (
        <>
          {fromList(mine)}
          <Group title="Crops found">{rows(shown)}</Group>
          {mine.length + shown.length === 0 && (
            <p>Nothing matches “{query.trim()}”. Try part of the name.</p>
          )}
        </>
      ) : (
        <>
          <Group title="Suggested for this bed">
            {best.filter(isOfKind).map((one) => (
              <CropRow
                key={one.key}
                title={titleOf(one.crop, one.variety?.name ?? one.item?.varietyName)}
                words={dateWords(one, today)}
                rotation={options.find(({ crop }) => crop.id === one.cropId)?.rotation}
                onSelect={() =>
                  onPick({ crop: one.crop, item: one.item ?? undefined, suggested: one })
                }
              />
            ))}
          </Group>
          {fromList(mine)}
          <Group title={isDone ? 'In season now' : 'Good to start now'}>
            {rows(shown.filter((o) => o.isOpen))}
          </Group>
          <Group title={isDone ? 'At another time' : 'Later'}>
            {rows(shown.filter((o) => !o.isOpen))}
          </Group>
        </>
      )}
    </div>
  );
}

function Group({ title, children }: { title: string; children: ReactNode[] }) {
  if (children.length === 0) return null;
  return (
    <section>
      <h3 className="border-t-(length:--stroke) border-rule pt-3 pb-1 text-lead">{title}</h3>
      <List label={title}>{children}</List>
    </section>
  );
}

function CropRow({
  title,
  words,
  rotation,
  onSelect,
}: {
  title: string;
  /** When it is started. */
  words: string;
  rotation: RotationCheck | undefined;
  onSelect: () => void;
}) {
  return (
    <ListRow
      title={title}
      detail={
        <>
          {words}
          {rotation && rotation.level !== 'ok' && (
            <span className="mt-1 block">
              <Stamp
                tone={rotation.level === 'avoid' ? 'today' : 'soon'}
                icon={RotateCcw}
                detail={describeReasons(rotation.reasons, { year: rotation.season })}
              >
                {rotationTitle(rotation.reasons)}.
              </Stamp>
            </span>
          )}
        </>
      }
      onSelect={onSelect}
    />
  );
}
