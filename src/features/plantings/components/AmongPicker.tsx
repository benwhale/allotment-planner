import { type ReactNode, useEffect, useMemo, useState } from 'react';
import { saved } from '@/app/shell';
import type { Bed, Crop, GrowItem } from '@/domain/types';
import { Button } from '@/ui/Button';
import { More } from '@/ui/More';
import { SaveBar } from '@/ui/SaveBar';
import type { Records } from '../model/advice';
import { companionsOf, guestOptions, pickedOf } from '../model/guests';
import type { Among } from '../model/mix';
import type { Place } from '../model/propose';
import { amongWords, amountWords, capital, guestsDoneWords } from '../model/words';
import { previewOf, usePreview } from '../preview';
import { saveGuests } from '../writes';
import { GuestRows } from './AmongParts';
import { chosenFrom, lookupFrom } from './use-sharing';

/**
 * What to put in among a planting: first the crops that do well there, of which several can be
 * planned in one go, and then any other.
 */
export function AmongPicker({
  among,
  bed,
  place,
  records,
  items,
  onSaved,
  children,
}: {
  among: Among;
  bed: Bed;
  place: Place;
  records: Records;
  items: readonly GrowItem[];
  onSaved: () => void;
  /** The choice of all crops. */
  children: ReactNode;
}) {
  const [picked, setPicked] = useState<readonly Crop['id'][]>([]);
  const [isSaving, setSaving] = useState(false);
  const options = useMemo(
    () => guestOptions(among, picked, place, lookupFrom(records, items, place)),
    [among, picked, place, records, items],
  );
  const guests = useMemo(() => pickedOf(options), [options]);
  const [first] = guests;

  const showOnMap = usePreview((s) => s.show);
  useEffect(() => {
    const companions = companionsOf(guests.slice(1));
    showOnMap(first ? previewOf(first.proposal, bed, { companions }) : null);
  }, [showOnMap, first, guests, bed]);
  useEffect(() => () => showOnMap(null), [showOnMap]);

  const pick = (cropId: Crop['id'], isPicked: boolean) => {
    const others = picked.filter((id) => id !== cropId);
    setPicked(isPicked ? [...others, cropId] : others);
  };
  const save = async () => {
    setSaving(true);
    const crops = guests.map(({ crop }) => crop);
    const title = guestsDoneWords(crops, among, bed);
    const chosen = guests.map((guest) => chosenFrom(guest, bed));
    if (await saved(title, saveGuests(chosen, title))) onSaved();
    else setSaving(false);
  };

  return (
    <div className="flex flex-col gap-4">
      <h3 className="text-heading">{capital(amongWords(among))}</h3>
      {options.length === 0 ? (
        children
      ) : (
        <>
          <GuestRows
            host={among[0].crop}
            isAlone={among.length === 1}
            options={options}
            onPick={pick}
            {...{ bed, place, records }}
          />
          {!first && <More label="Choose another crop">{children}</More>}
        </>
      )}
      {first && (
        <SaveBar>
          <Button block disabled={isSaving} onClick={() => void save()}>
            Plan {guests.length > 1 ? `${guests.length} crops` : amountWords(first.proposal)}
          </Button>
        </SaveBar>
      )}
    </div>
  );
}
