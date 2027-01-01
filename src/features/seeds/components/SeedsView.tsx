import { useMemo } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router';
import { isUsedUp, lineKey, packetsIn, replaceList, sowableFromBox } from '@/domain/seeds';
import { Button } from '@/ui/Button';
import { Loading } from '@/ui/EmptyState';
import { SegmentedControl } from '@/ui/SegmentedControl';
import { type Box, useSeedBox } from '../data';
import { type Part, pathToSeeds, useLeave } from '../paths';
import { BoxPart } from './BoxPart';
import { LineDialog } from './LineDialog';
import { PacketDialog } from './PacketDialog';
import { ReplacePart } from './ReplacePart';
import { SowPart } from './SowPart';

/** The seed box, as a view of Plan: what is there, what can be sown from it, and what to buy. */
export function SeedsView() {
  const box = useSeedBox();
  return box ? <Seeds box={box} /> : <Loading />;
}

/** Kept with a dialog that was opened from the page, so that closing it goes back there. */
interface Opened {
  isOnPage?: boolean;
}

const PARTS: Record<Part, string> = { box: 'In the box', sow: 'Sow now', replace: 'Replace' };

function Seeds({ box }: { box: Box }) {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const leave = useLeave();
  const { isOnPage } = (useLocation().state ?? {}) as Opened;
  const packets = useMemo(() => packetsIn(box), [box]);
  const sowables = useMemo(() => sowableFromBox(box), [box]);
  const lines = useMemo(() => replaceList(box), [box]);

  const show = params.get('show');
  const part: Part = show === 'sow' || show === 'replace' ? show : 'box';
  const counts: Record<Part, number> = {
    box: packets.filter(({ packet }) => !isUsedUp(packet)).length,
    sow: sowables.now.length,
    replace: lines.length,
  };
  // What is open is in the address, so that Back closes it.
  const open = (what: { packet?: string; line?: string }) =>
    navigate(pathToSeeds({ part, ...what }), { state: { isOnPage: true } satisfies Opened });
  const close = () => leave(isOnPage ? 1 : 0, pathToSeeds({ part }));
  const packet = packets.find(({ packet: { id } }) => id === params.get('packet'));
  const line = lines.find((one) => lineKey(one) === params.get('line'));
  return (
    <div className="flex flex-col gap-4">
      <SegmentedControl
        label="Seed box"
        value={part}
        options={(Object.keys(PARTS) as Part[]).map((value) => ({
          value,
          label: `${PARTS[value]} ${counts[value]}`,
        }))}
        onChange={(next) => navigate(pathToSeeds({ part: next }), { replace: true })}
      />
      {part === 'box' && (
        <BoxPart box={box} packets={packets} onOpen={(id) => open({ packet: id })} />
      )}
      {part === 'sow' && (
        <SowPart box={box} sowables={sowables} onOpen={(id) => open({ packet: id })} />
      )}
      {part === 'replace' && (
        <>
          <ReplacePart box={box} lines={lines} onOpen={(key) => open({ line: key })} />
          <Button
            variant="quiet"
            className="-ml-4 self-start"
            onClick={() => navigate('/plan/shopping')}
          >
            What to buy besides seed
          </Button>
        </>
      )}
      {packet && <PacketDialog key={packet.packet.id} box={box} packet={packet} onClose={close} />}
      {line && <LineDialog key={lineKey(line)} box={box} line={line} onClose={close} />}
    </div>
  );
}
