import { useState } from 'react';
import { saved } from '@/app/shell';
import { harvestWords } from '@/domain/schedule';
import type { Crop, CustomVariety } from '@/domain/types';
import { Button } from '@/ui/Button';
import { Dialog } from '@/ui/Dialog';
import { Stepper, TextField } from '@/ui/Fields';
import { More } from '@/ui/More';
import { useIsInUse } from '../data';
import { goesBySeason, idFor, varietyFrom, varietyPacketOf } from '../model/own';
import { deleteVariety, saveVariety } from '../writes';
import { InUse } from './InUse';
import { MonthsField } from './MonthsField';

/** Adds a variety that the library does not have, or changes one that was added. */
export function OwnVarietyDialog({
  crop,
  row,
  onSaved,
  onDeleted,
  onClose,
}: {
  crop: Crop;
  row: CustomVariety | null;
  onSaved: (varietyId: string) => void;
  onDeleted: () => void;
  onClose: () => void;
}) {
  const [packet, setPacket] = useState(() => varietyPacketOf(row?.variety));
  const [isTried, setTried] = useState(false);
  const set = (change: Partial<typeof packet>) => setPacket((before) => ({ ...before, ...change }));
  const { verb, doing } = harvestWords(crop);
  const isInUse = useIsInUse(crop.id, row?.variety.id);

  const save = async () => {
    if (!packet.name.trim()) return setTried(true);
    const isTaken = (id: string) => crop.varieties.some((variety) => variety.id === id);
    const id = row?.variety.id ?? idFor(packet.name, isTaken);
    const variety = varietyFrom(packet, crop, id);
    const title = `${variety.name} ${row ? 'changed' : 'added'}`;
    if (await saved(title, saveVariety(crop.id, variety, row))) onSaved(id);
  };
  const remove = async (own: CustomVariety) => {
    if (await saved(`${own.variety.name} deleted`, deleteVariety(own))) onDeleted();
  };
  return (
    <Dialog
      open
      onClose={onClose}
      title={row ? `Change ${row.variety.name}` : 'Add a variety'}
      actions={
        <>
          <Button onClick={() => void save()}>Save</Button>
          {row && !isInUse && (
            <Button variant="destructive" onClick={() => void remove(row)}>
              Delete it
            </Button>
          )}
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <TextField
          label="Name of the variety"
          value={packet.name}
          autoComplete="off"
          onChange={(e) => set({ name: e.target.value })}
          {...(isTried && !packet.name.trim() && { error: 'Give it a name.' })}
        />
        <More
          label="Say when it is ready"
          isOpen={packet.picking.length > 0 || packet.weeks !== null}
        >
          {goesBySeason(crop) ? (
            <MonthsField
              label={verb}
              months={packet.picking}
              onChange={(picking) => set({ picking })}
            />
          ) : (
            <Stepper
              label={`Weeks until ${doing}`}
              value={packet.weeks ?? usualWeeks(crop)}
              min={1}
              max={104}
              onChange={(weeks) => set({ weeks })}
            />
          )}
        </More>
        <TextField
          label="Notes"
          value={packet.notes}
          onChange={(e) => set({ notes: e.target.value })}
        />
        {row && isInUse && <InUse />}
      </div>
    </Dialog>
  );
}

/** As for the crop itself, to go on from. */
const usualWeeks = ({ daysToMaturity: [least, most] }: Crop) => Math.round((least + most) / 14);
