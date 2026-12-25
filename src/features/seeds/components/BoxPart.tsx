import { PackageOpen, Plus } from 'lucide-react';
import { useDeferredValue, useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { isUsedUp, type Packet, packetWords } from '@/domain/seeds';
import { Button } from '@/ui/Button';
import { Card, List, ListRow } from '@/ui/Card';
import { EmptyState } from '@/ui/EmptyState';
import { SearchField } from '@/ui/Fields';
import { SeedStamp } from '@/ui/SeedStamp';
import type { Box } from '../data';
import { packetsNamed } from '../model/find';
import { packetTitle } from '../model/words';
import { pathToNewPacket } from '../paths';
import { CropTile } from './CropTile';

/** More than fit on a screen or two, so that looking for one takes longer than typing its name. */
const MANY = 12;

/** What do I have? Every packet, by crop, with how good it still is. */
export function BoxPart({
  box,
  packets,
  onOpen,
}: {
  box: Box;
  packets: readonly Packet[];
  onOpen: (packetId: string) => void;
}) {
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const hasSearch = packets.length > MANY;
  const wanted = useDeferredValue(hasSearch ? search : '');
  const found = useMemo(() => packetsNamed(packets, wanted), [packets, wanted]);
  const add = <Button onClick={() => navigate(pathToNewPacket())}>Add a packet</Button>;
  if (packets.length === 0) {
    return (
      <EmptyState icon={PackageOpen} title="Your seed box is empty" action={add}>
        Add the packets you have. You can then see which of them can be sown now, and which are too
        old to count on.
      </EmptyState>
    );
  }

  const rows = (title: string, shown: readonly Packet[]) => (
    <List label={title}>
      {shown.map((packet) => (
        <ListRow
          key={packet.packet.id}
          picture={<CropTile crop={packet.crop} />}
          title={packetTitle(packet.crop, packet.packet)}
          detail={packetWords(packet.packet, packet.crop)}
          // What is used up has nothing in it that could be good or bad.
          aside={
            !isUsedUp(packet.packet) && <SeedStamp judged={packet} today={box.today} inColumn />
          }
          onSelect={() => onOpen(packet.packet.id)}
        />
      ))}
    </List>
  );
  const kept = found.filter(({ packet }) => !isUsedUp(packet));
  const used = found.filter(({ packet }) => isUsedUp(packet));
  return (
    <>
      <Button icon={Plus} className="self-start" onClick={() => navigate(pathToNewPacket())}>
        Add a packet
      </Button>
      {hasSearch && <SearchField label="Find a packet" value={search} onChange={setSearch} />}
      {found.length === 0 && <p>No packet in the box matches “{wanted.trim()}”.</p>}
      {kept.length > 0 && rows('In the box', kept)}
      {used.length > 0 && <Card title="Used up">{rows('Used up', used)}</Card>}
    </>
  );
}
