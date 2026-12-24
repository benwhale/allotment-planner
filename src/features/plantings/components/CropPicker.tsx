import { RotateCcw } from 'lucide-react';
import { type ReactNode, useMemo, useState } from 'react';
import type { Catalogue } from '@/data/crops';
import { yearOf } from '@/domain/dates';
import { describeReasons } from '@/domain/reasons';
import { startWords } from '@/domain/schedule';
import type { Crop } from '@/domain/types';
import { List, ListRow } from '@/ui/Card';
import { SearchField } from '@/ui/Fields';
import { SegmentedControl } from '@/ui/SegmentedControl';
import { Stamp } from '@/ui/Stamp';
import { historyOf, type Records } from '../model/advice';
import { type CropOption, cropOptions } from '../model/choices';
import { titleOf } from '../model/grown';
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

/** The crop library, with what can go into this bed now at the top. */
export function CropPicker({
  bedId,
  catalogue,
  place,
  records,
  onPick,
}: {
  bedId: string;
  catalogue: Pick<Catalogue, 'crops'>;
  place: Place;
  records: Records;
  onPick: (crop: Crop, varietyId: string | undefined) => void;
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
  const isSearch = query.trim() !== '';
  const kinds = KINDS.filter(
    ({ value }) => value === 'all' || catalogue.crops.some((c) => c.category === value),
  );
  const shown =
    isSearch || kind === 'all' ? options : options.filter((o) => o.crop.category === kind);
  const rows = (some: readonly CropOption[]) =>
    some.map((option) => (
      <CropRow key={option.crop.id} option={option} today={today} onPick={onPick} />
    ));

  return (
    <div className="flex flex-col gap-4">
      <SearchField label="Find a crop or variety" value={query} onChange={setQuery} />
      {!isSearch && catalogue.crops.length > MANY && (
        <SegmentedControl label="Kind of crop" value={kind} options={kinds} onChange={setKind} />
      )}
      {isSearch ? (
        shown.length > 0 ? (
          <List label="Crops found">{rows(shown)}</List>
        ) : (
          <p>Nothing matches “{query.trim()}”. Try part of the name.</p>
        )
      ) : (
        <>
          <Group title="Good to start now">{rows(shown.filter((o) => o.isOpen))}</Group>
          <Group title="Later">{rows(shown.filter((o) => !o.isOpen))}</Group>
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
  option,
  today,
  onPick,
}: {
  option: CropOption;
  today: string;
  onPick: (crop: Crop, varietyId: string | undefined) => void;
}) {
  const { crop, variety, rotation } = option;
  const isTooSoon = rotation.level !== 'ok';
  return (
    <ListRow
      title={titleOf(crop, variety?.name)}
      detail={
        <>
          {startWords(crop, option, today)}
          {isTooSoon && (
            <span className="mt-1 block">
              <Stamp
                tone={rotation.level === 'avoid' ? 'today' : 'soon'}
                icon={RotateCcw}
                detail={describeReasons(rotation.reasons, { year: rotation.season })}
              >
                Too soon.
              </Stamp>
            </span>
          )}
        </>
      }
      onSelect={() => onPick(crop, variety?.id)}
    />
  );
}
