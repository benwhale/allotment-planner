import { useState } from 'react';
import { varietyHint } from '@/domain/schedule';
import {
  cropFrom,
  isUsable,
  isUsedUp,
  nameOn,
  type Packet,
  type PacketBox,
  packetWords,
  tooFewFor,
  whyWords,
} from '@/domain/seeds';
import type { Crop, CropMethod, FrostDates, ISODate } from '@/domain/types';
import { Chip, ChipRow } from '@/ui/Chip';
import { SwitchRow, TextField } from '@/ui/Fields';
import { More } from '@/ui/More';
import { SeedStamp } from '@/ui/SeedStamp';
import type { VarietyChoice } from '../model/known';
import type { Taken } from '../model/packet';

interface Props {
  crop: Crop;
  /** What the user said. */
  choice: VarietyChoice;
  /** What that comes to, with a packet that goes without saying. */
  taken: Taken;
  /** What there is in the seed box to choose from, and what that is judged by. */
  packets: readonly Packet[];
  box: PacketBox;
  /** How many plants are to come from the packet. */
  plants?: number;
  /** How it is started, and when that can be. Absent for one that grows already. */
  toStart?: { method: CropMethod; frost: FrostDates; today: ISODate } | undefined;
  onChange: (choice: VarietyChoice) => void;
}

/** What it is started from: a packet in the seed box, or any variety with or without a name. */
export function VarietyPicker(props: Props) {
  const { crop, choice, taken, packets, toStart, onChange } = props;
  const { variety, packet: ticked } = taken;
  const [typed, setTyped] = useState(choice.id ? '' : (choice.name ?? ''));
  const [isNaming, setNaming] = useState(typed !== '');
  // The packet that somebody ticked has a name of its own.
  const hasField = isNaming && !(choice.packetId && ticked?.variety);
  // One without a name can be of any variety.
  const kept = ticked && !ticked.variety ? ticked.packet.id : undefined;

  const known = crop.varieties.find(({ id }) => id === variety.id);
  const from = ticked ? cropFrom(ticked) : crop;
  // Nobody knows the season of a name that somebody typed.
  const hint =
    toStart && (known || !variety.name)
      ? varietyHint(
          { crop: from, variety: known, method: toStart.method },
          toStart.frost,
          toStart.today,
        )
      : null;
  const pick = (next: VarietyChoice) => {
    setNaming(false);
    onChange({ ...next, ...(kept && { packetId: kept }) });
  };
  const type = (text: string) => {
    setNaming(true);
    setTyped(text);
    onChange({ name: text.trim() || undefined, packetId: kept });
  };
  return (
    <div className="flex flex-col gap-3">
      {packets.length > 0 && <Packets {...props} />}
      <div className="flex flex-col gap-2">
        {packets.length > 0 && <p className="text-small font-semibold">All varieties</p>}
        <ChipRow label="Variety">
          <Chip selected={!variety.name && !hasField} onClick={() => pick({ packetId: null })}>
            Any variety
          </Chip>
          {crop.varieties.map(({ id, name }) => (
            <Chip
              key={id}
              selected={variety.id === id && !hasField}
              onClick={() => pick({ id, name })}
            >
              {name}
            </Chip>
          ))}
          <Chip selected={hasField} onClick={() => type(typed)}>
            Another
          </Chip>
        </ChipRow>
        {hasField && (
          <TextField
            label="Name of the variety"
            value={typed}
            autoComplete="off"
            onChange={(e) => type(e.target.value)}
          />
        )}
        {hint && <p>{hint}</p>}
      </div>
    </div>
  );
}

/** With more packets of one crop than this, the rest wait behind a button. */
const FEW = 4;

function Packets({ crop, choice, taken, packets, box, plants = 0, onChange }: Props) {
  const rows = (some: readonly Packet[]) =>
    some.map((packet) => {
      const isTicked = packet === taken.packet;
      const notes = isTicked ? notesOn(packet, plants, box) : '';
      return (
        <div key={packet.packet.id}>
          <SwitchRow
            label={nameOn(packet)}
            detail={packetWords(packet.packet, crop)}
            aside={
              !isUsedUp(packet.packet) && <SeedStamp judged={packet} today={box.today} inColumn />
            }
            checked={isTicked}
            onChange={(isOn) => onChange({ ...choice, packetId: isOn ? packet.packet.id : null })}
          />
          {notes && <p className="pb-3 pl-10 text-small">{notes}</p>}
        </div>
      );
    });
  const others = packets.slice(FEW);
  return (
    <div>
      <p className="text-small font-semibold">From your seed box</p>
      <div className="divide-y divide-line">{rows(packets.slice(0, FEW))}</div>
      {others.length > 0 && (
        <More
          label={`Show all ${packets.length} packets`}
          isOpen={others.some((packet) => packet === taken.packet)}
        >
          <div className="divide-y divide-line border-t border-line">{rows(others)}</div>
        </More>
      )}
    </div>
  );
}

/** What to know about the packet that was chosen: why it may not come up, and whether it will do. */
function notesOn(packet: Packet, plants: number, box: PacketBox): string {
  if (isUsedUp(packet.packet)) return '';
  const reasons = [
    ...(isUsable(packet) ? [] : packet.reasons),
    ...(tooFewFor(packet, plants) ?? []),
  ];
  return whyWords(reasons, box);
}
