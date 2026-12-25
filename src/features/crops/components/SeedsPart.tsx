import { useNavigate } from 'react-router';
import { nameOn, type Packet, packetWords } from '@/domain/seeds';
import type { ISODate } from '@/domain/types';
import { Card, List, ListRow } from '@/ui/Card';
import { SeedStamp } from '@/ui/SeedStamp';
import { pathToPacket } from '../paths';

interface Props {
  packets: readonly Packet[];
  today: ISODate;
}

/** What the seed box has of a crop. */
export const SeedsPart = ({ packets, today }: Props) => (
  <Card title="In your seed box">
    <Packets label="In your seed box" packets={packets} today={today} titleOn={nameOn} />
  </Card>
);

/** What it has of one variety, in the dialog that is about that. */
export const VarietySeeds = ({ packets, today }: Props) => (
  <Packets label="Seed" packets={packets} today={today} titleOn={() => 'In your seed box'} />
);

/** Each with how good it still is. A tap opens it in the seed box. */
function Packets({
  label,
  packets,
  today,
  titleOn,
}: Props & { label: string; titleOn: (packet: Packet) => string }) {
  const navigate = useNavigate();
  return (
    <List label={label}>
      {packets.map((from) => (
        <ListRow
          key={from.packet.id}
          title={titleOn(from)}
          detail={packetWords(from.packet, from.crop)}
          aside={<SeedStamp judged={from} today={today} inColumn />}
          onSelect={() => navigate(pathToPacket(from.packet.id))}
        />
      ))}
    </List>
  );
}
