import { PackageOpen } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router';
import { Screen } from '@/app/shell';
import type { Crop, SeedPacket } from '@/domain/types';
import { Button } from '@/ui/Button';
import { EmptyState, Loading } from '@/ui/EmptyState';
import { type Box, useSeedBox } from '../data';
import { draftOf, newDraft } from '../model/draft';
import { packetTitle } from '../model/words';
import { type Named, pathToEditPacket, pathToNewPacket, SEEDS, useLeave } from '../paths';
import { say, unsay } from '../say';
import { type Filled, savePacket } from '../writes';
import { CropFinder, Finder } from './Finder';
import { PacketForm } from './PacketForm';

/** Kept with a step that was opened from the one before: how many of them there are to go back over. */
interface Step {
  steps?: number;
}

/**
 * Adding a packet. Its crop and its variety come first, and then one page with the rest filled in.
 * What is known so far is in the address, so that Back goes back a step.
 */
export function NewPacketPage() {
  const box = useSeedBox();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { steps = 0 } = (useLocation().state ?? {}) as Step;
  const variety = params.get('variety') ?? '';
  const crop = box?.crops(params.get('crop') ?? '');
  const pick = (named: Named) => {
    // What was said about the packet before it would cover the buttons of this one.
    unsay();
    navigate(pathToNewPacket(named), { state: { steps: steps + 1 } satisfies Step });
  };
  return (
    <Screen title="Add a packet" back={SEEDS}>
      {!box ? (
        <Loading />
      ) : crop ? (
        <NewPacket
          key={`${crop.id} ${variety}`}
          box={box}
          crop={crop}
          variety={variety}
          steps={steps}
        />
      ) : variety ? (
        <CropFinder crops={box.catalogue.crops} varietyName={variety} onPick={pick} />
      ) : (
        <Finder crops={box.catalogue.crops} onPick={pick} />
      )}
    </Screen>
  );
}

function NewPacket({
  box,
  crop,
  variety,
  steps,
}: {
  box: Box;
  crop: Crop;
  variety: string;
  steps: number;
}) {
  const navigate = useNavigate();
  const leave = useLeave();
  const [isSaving, setIsSaving] = useState(false);
  // Links from elsewhere in the app name a variety by its id.
  const name = crop.varieties.find(({ id }) => id === variety)?.name ?? variety;
  const save = async (filled: Filled, goOn: () => void) => {
    setIsSaving(true);
    try {
      const said = `${packetTitle(crop, filled.packet)} added to the box`;
      const { packetId, historyId } = await savePacket(said, filled);
      goOn();
      say(said, historyId, {
        otherAction: { label: 'Change it', run: () => navigate(pathToEditPacket(packetId)) },
      });
    } finally {
      setIsSaving(false);
    }
  };
  return (
    <PacketForm
      box={box}
      crop={crop}
      initial={newDraft(crop, name, box)}
      onChangeCrop={
        <Button
          variant="quiet"
          className="-mr-4 shrink-0"
          onClick={() => leave(steps, pathToNewPacket())}
        >
          Change crop
        </Button>
      }
      actions={(filled, isReady) => (
        <>
          <Button
            disabled={isSaving || !isReady}
            onClick={() => void save(filled, () => leave(steps + 1, SEEDS))}
          >
            Add to the box
          </Button>
          <Button
            variant="secondary"
            disabled={isSaving || !isReady}
            onClick={() => void save(filled, () => leave(steps, pathToNewPacket()))}
          >
            Add it, then another
          </Button>
        </>
      )}
    />
  );
}

/** Changing what is on record about a packet. */
export function EditPacketPage() {
  const { id = '' } = useParams();
  const box = useSeedBox();
  const packet = box?.packets.find((row) => row.id === id);
  const crop = packet && box?.crops(packet.cropId);
  let content: ReactNode;
  if (!box) content = <Loading />;
  else if (packet && crop) content = <EditPacket key={id} box={box} crop={crop} packet={packet} />;
  else {
    content = (
      <EmptyState icon={PackageOpen} title="This packet is not in the box">
        It may have been removed.
      </EmptyState>
    );
  }
  return (
    <Screen title="Change packet" back={SEEDS}>
      {content}
    </Screen>
  );
}

function EditPacket({ box, crop, packet }: { box: Box; crop: Crop; packet: SeedPacket }) {
  const leave = useLeave();
  const [isSaving, setIsSaving] = useState(false);
  const save = async (changed: Filled) => {
    setIsSaving(true);
    try {
      const said = `${packetTitle(crop, changed.packet)} changed`;
      const { historyId } = await savePacket(said, changed, packet);
      leave(1, SEEDS);
      say(said, historyId);
    } finally {
      setIsSaving(false);
    }
  };
  return (
    <PacketForm
      box={box}
      crop={crop}
      before={packet}
      initial={draftOf(packet, crop)}
      actions={(changed, isReady) => (
        <Button disabled={isSaving || !isReady} onClick={() => void save(changed)}>
          Save
        </Button>
      )}
    />
  );
}
