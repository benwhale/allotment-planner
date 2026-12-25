import { PackageOpen } from 'lucide-react';
import { useNavigate } from 'react-router';
import { startWords } from '@/domain/schedule';
import type { Sowable, Sowables } from '@/domain/seeds';
import { Button } from '@/ui/Button';
import { Card, List, ListRow } from '@/ui/Card';
import { EmptyState } from '@/ui/EmptyState';
import { SeedStamp } from '@/ui/SeedStamp';
import type { Box } from '../data';
import { packetTitle, planWords, waitWords } from '../model/words';
import { pathToNewPacket, pathToPlant } from '../paths';
import { CropTile } from './CropTile';

const GROUPS: readonly { key: keyof Sowables; title: string }[] = [
  { key: 'now', title: 'Now' },
  { key: 'soon', title: 'In the next four weeks' },
  { key: 'later', title: 'Later this year' },
  { key: 'nextYear', title: 'Next year' },
];

/** What could I sow? Everything with something left in it, by when it can be started here. */
export function SowPart({
  box,
  sowables,
  onOpen,
}: {
  box: Box;
  sowables: Sowables;
  onOpen: (packetId: string) => void;
}) {
  const navigate = useNavigate();
  const groups = GROUPS.map((group) => ({ ...group, rows: sowables[group.key] })).filter(
    ({ rows }) => rows.length > 0,
  );
  const [first] = groups.flatMap(({ rows }) => rows);
  if (!first) {
    return (
      <EmptyState
        icon={PackageOpen}
        title="Nothing in the box to sow"
        action={<Button onClick={() => navigate(pathToNewPacket())}>Add a packet</Button>}
      >
        The packets that you add show here when their time comes, with the dates for your plot.
      </EmptyState>
    );
  }
  return (
    <>
      {sowables.now.length === 0 && <p className="text-lead">{waitWords(first)}</p>}
      {groups.map(({ key, title, rows }) => (
        <Card key={key} title={title}>
          <List label={title}>
            {rows.map((row) => (
              <SowRow key={row.packet.id} box={box} row={row} onOpen={onOpen} />
            ))}
          </List>
        </Card>
      ))}
    </>
  );
}

function SowRow({
  box: { beds, today },
  row,
  onOpen,
}: {
  box: Box;
  row: Sowable;
  onOpen: (packetId: string) => void;
}) {
  const navigate = useNavigate();
  const { crop, packet, start, inPlan, underWay, state } = row;
  const isPlanned = inPlan.length > 0 || underWay.length > 0;
  // What is sown in turns can be sown again. The rest is done for the year.
  const needsBed =
    inPlan.every(({ planting }) => !planting) &&
    (underWay.length === 0 || crop.succession !== undefined);
  return (
    <ListRow
      picture={<CropTile crop={crop} />}
      title={packetTitle(crop, packet)}
      detail={
        <>
          {startWords(crop, start, today)}.{isPlanned && ` ${planWords(row, beds)}`}
          {state !== 'good' && (
            <span className="mt-1 block">
              <SeedStamp judged={row} today={today} />
            </span>
          )}
        </>
      }
      onSelect={() => onOpen(packet.id)}
      action={
        needsBed && (
          <Button
            variant="secondary"
            aria-label={`Plan it: ${packetTitle(crop, packet)}`}
            className="shrink-0"
            onClick={() => navigate(pathToPlant(packet, start))}
          >
            Plan it
          </Button>
        )
      }
    />
  );
}
