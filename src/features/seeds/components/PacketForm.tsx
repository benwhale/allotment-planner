import { type ReactNode, useState } from 'react';
import { countWord, packetState, stocksOf, stockWord, whyWords } from '@/domain/seeds';
import type { Crop, SeedPacket } from '@/domain/types';
import type { PhotoDraft } from '@/services/photos/drafts';
import { PhotoField, usePhotoDrafts } from '@/services/photos/PhotoField';
import { Chip, ChipRow } from '@/ui/Chip';
import { TextField } from '@/ui/Fields';
import { More } from '@/ui/More';
import { SeedStamp } from '@/ui/SeedStamp';
import { SegmentedControl } from '@/ui/SegmentedControl';
import type { Box } from '../data';
import {
  countOf,
  type Draft,
  packetFrom,
  varietyNamed,
  withStock,
  withYear,
  yearsFor,
} from '../model/draft';
import { AMOUNTS } from '../model/words';
import type { Filled } from '../writes';
import { CropTile } from './CropTile';

/** What is on a packet. Everything but its variety is filled in already, and most of it is hidden. */
export function PacketForm({
  box,
  crop,
  before,
  initial,
  onChangeCrop,
  actions,
}: {
  box: Box;
  crop: Crop;
  /** What is on record, for a packet that is changed. */
  before?: SeedPacket;
  initial: Draft;
  onChangeCrop?: ReactNode;
  /** The buttons at the end, which are given what the form says, and whether that can be saved. */
  actions: (filled: Filled, isReady: boolean) => ReactNode;
}) {
  const { today, frost } = box;
  const [draft, setDraft] = useState(initial);
  const [varieties] = useState(() => chosenFirst(crop, initial.varietyName));
  const [hadPhotos] = useState(() => before?.photoIds ?? []);
  const drafts = usePhotoDrafts(useState<PhotoDraft[]>(() => hadPhotos.map((id) => ({ id }))));
  const change = (part: Partial<Draft>) => setDraft((was) => ({ ...was, ...part }));
  const { varietyName, stock, year, amount } = draft;
  const chosen = varietyNamed(crop, varietyName);
  const packet = packetFrom(draft, crop, today, before);
  const judged = packetState(packet, crop, frost, today);
  const stocks = stocksOf(crop);
  const isSeed = stock === 'seeds';
  const yearLabel = isSeed ? 'Year on the packet' : 'For planting in';
  const badCount = draft.count.trim() !== '' && countOf(draft.count) === undefined;
  return (
    <>
      <div className="flex items-center gap-3">
        <CropTile crop={crop} />
        <h2 className="min-w-0 flex-1 text-heading">{crop.name}</h2>
        {onChangeCrop}
      </div>
      <div className="flex flex-col gap-2">
        <TextField
          label="Variety"
          autoComplete="off"
          value={varietyName}
          onChange={(e) => change({ varietyName: e.target.value })}
        />
        {varieties.length > 0 && (
          <ChipRow label="Varieties in the library">
            {varieties.map(({ id, name }) => (
              <Chip
                key={id}
                selected={chosen?.id === id}
                onClick={() => change({ varietyName: chosen?.id === id ? '' : name })}
              >
                {name}
              </Chip>
            ))}
          </ChipRow>
        )}
      </div>
      {stocks.length > 1 && (
        <SegmentedControl
          showLabel
          label="What is in it"
          value={stock}
          options={stocks.map((value) => ({ value, label: stockWord(value) }))}
          onChange={(next) =>
            change(
              next === initial.stock ? datesOf(initial) : withStock(crop, varietyName, next, box),
            )
          }
        />
      )}
      <div className="flex flex-col gap-1">
        <h3 className="font-sans text-small font-semibold">{yearLabel}</h3>
        <ChipRow label={yearLabel}>
          {[null, ...yearsFor(crop, draft, box, before)].map((value) => (
            <Chip
              key={value}
              selected={year === value}
              onClick={() => change(withYear(draft, value))}
            >
              {value ?? (isSeed ? 'No year' : 'Not sure')}
            </Chip>
          ))}
        </ChipRow>
        <div className="mt-2 flex flex-col items-start gap-1">
          <SeedStamp judged={judged} today={today} />
          <p>{whyWords(judged.reasons, box)}</p>
        </div>
      </div>
      <SegmentedControl
        showLabel
        label="How much is in it"
        value={amount}
        options={before ? AMOUNTS : AMOUNTS.filter(({ value }) => value !== 'empty')}
        onChange={(next) => change({ amount: next })}
      />
      <div className="flex flex-col gap-2">
        <h3 className="font-sans text-small font-semibold">Photos of the packet</h3>
        <PhotoField drafts={drafts} />
      </div>
      <More
        label="Sow-by date, count, supplier or notes"
        isOpen={before !== undefined && hasMore(draft)}
      >
        <TextField
          type="date"
          label={isSeed ? 'Sow by' : 'Plant by'}
          value={draft.sowBy}
          onChange={(e) => change({ sowBy: e.target.value })}
        />
        <TextField
          label={`How many ${countWord(stock, before)}`}
          hint="Only if you have counted. Then the list can say when it is too little for your plan."
          error={badCount ? 'Use a whole number, such as 40.' : undefined}
          inputMode="numeric"
          autoComplete="off"
          value={draft.count}
          onChange={(e) => change({ count: e.target.value })}
        />
        <TextField
          label="Supplier"
          autoComplete="off"
          value={draft.supplier}
          onChange={(e) => change({ supplier: e.target.value })}
        />
        <TextField
          label="Notes"
          autoComplete="off"
          value={draft.notes}
          onChange={(e) => change({ notes: e.target.value })}
        />
      </More>
      <div className="flex flex-col gap-3">
        {actions({ packet, photos: drafts.photos, hadPhotos }, !badCount && !drafts.isBusy)}
      </div>
    </>
  );
}

/** A tap on the other kind and back leaves the dates as they were. */
const datesOf = ({ stock, year, sowBy }: Draft) => ({ stock, year, sowBy });

/** The one that was chosen in the search leads the row, where it can be seen. */
function chosenFirst({ varieties, ...crop }: Crop, varietyName: string) {
  const chosen = varietyNamed({ varieties, ...crop }, varietyName);
  return chosen ? [chosen, ...varieties.filter(({ id }) => id !== chosen.id)] : varieties;
}

const hasMore = ({ sowBy, count, supplier, notes }: Draft) =>
  Boolean(sowBy || count || supplier || notes);
