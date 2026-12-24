import { Sprout } from 'lucide-react';
import { useRef, useState } from 'react';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router';
import { Screen, saved } from '@/app/shell';
import { searchCrops } from '@/data/crops';
import { rotationGroups } from '@/domain/rotation';
import { cropNoun, harvestWords } from '@/domain/schedule';
import type { Crop, CustomCrop, RotationGroup } from '@/domain/types';
import { Button } from '@/ui/Button';
import { Card, List, ListRow } from '@/ui/Card';
import { EmptyState, Loading } from '@/ui/EmptyState';
import { SearchField, SelectField, Stepper, TextField } from '@/ui/Fields';
import { type Library, useIsInUse, useLibrary, useOwnCrop, useOwnVarieties } from '../data';
import { checkPacket, cropFrom, idFor } from '../model/own';
import { isRaised, isSeedbed, type Packet, packetOf } from '../model/packet';
import { CROPS, pathToCrop, pathToNewCrop, useLeave } from '../paths';
import { deleteCrop, saveCrop } from '../writes';
import { CropTile } from './CropTile';
import { InUse } from './InUse';
import { MonthsField } from './MonthsField';

/** Adds a crop of the user's own: first what it grows like, and then what its packet says. */
export function NewCropPage() {
  const library = useLibrary();
  const [params] = useSearchParams();
  const name = params.get('name') ?? '';
  const like = library?.catalogue.crop(params.get('like') ?? '');
  return (
    <Screen title="Add your own crop" back={CROPS}>
      {!library ? (
        <Loading />
      ) : like ? (
        <PacketForm key={like.id} library={library} like={like} name={name} row={null} />
      ) : (
        <Likeness library={library} name={name} />
      )}
    </Screen>
  );
}

/** The nearest crop in the library. It lends its needs, jobs and problems. */
function Likeness({ library, name }: { library: Library; name: string }) {
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const { crops } = library.catalogue;
  const found = search.trim() ? searchCrops(crops, search).map(({ crop }) => crop) : crops;
  return (
    <>
      <p className="text-lead">What does {name ? `“${name}”` : 'it'} grow like?</p>
      <p>Pick the nearest crop. Its needs and its jobs are copied, and you change what differs.</p>
      <SearchField label="Find a crop" value={search} onChange={setSearch} />
      {found.length === 0 ? (
        <p>Nothing matches “{search.trim()}”. Try part of the name.</p>
      ) : (
        <List label="Crops">
          {[...new Set(found)].map((crop) => (
            <ListRow
              key={crop.id}
              picture={<CropTile crop={crop} />}
              title={crop.name}
              // The two steps are one page to go back from.
              onSelect={() => navigate(pathToNewCrop(name, crop.id), { replace: true })}
            />
          ))}
        </List>
      )}
    </>
  );
}

/** What the back of the packet says. It starts from what is known of the crop that it is like. */
function PacketForm({
  library,
  like,
  name,
  row,
}: {
  library: Library;
  like: Crop;
  name: string;
  /** The user's own crop that is being changed, or null for a new one. */
  row: CustomCrop | null;
}) {
  const { catalogue, frost } = library;
  const navigate = useNavigate();
  const { state } = useLocation();
  const [packet, setPacket] = useState<Packet>(() => {
    const given = packetOf(like, frost, row !== null);
    return row ? given : { ...given, name, notes: '' };
  });
  const [isTried, setTried] = useState(false);
  const [isSaving, setSaving] = useState(false);
  const { faults, hints } = checkPacket(packet, like, frost);
  const shown = isTried ? faults : {};
  const set = (change: Partial<Packet>) => setPacket((before) => ({ ...before, ...change }));

  const form = useRef<HTMLDivElement>(null);
  const showFault = () => {
    setTried(true);
    requestAnimationFrame(() =>
      form.current?.querySelector('[role=alert]')?.scrollIntoView({ block: 'center' }),
    );
  };
  const save = async () => {
    if (Object.keys(faults).length > 0) return showFault();
    setSaving(true);
    const id = row?.crop.id ?? idFor(packet.name, (taken) => catalogue.crop(taken) !== undefined);
    const crop = cropFrom(packet, like, id, frost);
    const title = `${crop.name} ${row ? 'changed' : 'added'}`;
    if (!(await saved(title, saveCrop(crop, row)))) return setSaving(false);
    if (row && state?.isOnPage) navigate(-1);
    else navigate(pathToCrop(id), { replace: true });
  };

  const months = (field: 'indoors' | 'outdoors' | 'planting' | 'picking', label: string) => (
    <MonthsField
      label={label}
      months={packet[field]}
      hint={hints[field]}
      error={shown[field]}
      onChange={(next) => set({ [field]: next })}
    />
  );
  return (
    <div ref={form} className="flex flex-col gap-5">
      {!row && (
        <List>
          <ListRow
            picture={<CropTile crop={like} />}
            title={`Grows like ${cropNoun(like)}`}
            detail="What you do not change here comes from there."
            onSelect={() => navigate(pathToNewCrop(packet.name), { replace: true })}
          />
        </List>
      )}
      <TextField
        label="Name"
        value={packet.name}
        autoComplete="off"
        onChange={(e) => set({ name: e.target.value })}
        {...(shown.name && { error: shown.name })}
      />
      {months('indoors', 'Sow indoors')}
      {months('outdoors', isSeedbed(like) ? 'Sow in a seedbed' : 'Sow outdoors')}
      {months('planting', isRaised(packet, like) ? 'Plant out' : 'Plant')}
      {months('picking', like.category === 'green-manure' ? 'Dig in' : harvestWords(like).verb)}
      <Stepper
        label="Between plants"
        unit="cm"
        value={packet.inRowCm}
        min={1}
        max={1000}
        onChange={(inRowCm) => set({ inRowCm })}
      />
      <Stepper
        label="Between rows"
        unit="cm"
        value={packet.betweenRowCm}
        min={1}
        max={1000}
        onChange={(betweenRowCm) => set({ betweenRowCm })}
      />
      <SelectField<RotationGroup>
        label="Family"
        hint="It decides how long a bed rests before the next one."
        value={packet.group}
        options={FAMILIES}
        onChange={(group) => set({ group })}
      />
      <TextField
        label="Notes"
        value={packet.notes}
        onChange={(e) => set({ notes: e.target.value })}
      />
      <Button disabled={isSaving} onClick={() => void save()}>
        Save
      </Button>
    </div>
  );
}

const FAMILIES = (Object.keys(rotationGroups) as RotationGroup[]).map((value) => ({
  value,
  label: rotationGroups[value].name,
}));

/** Changes a crop of the user's own, or takes it away. */
export function EditCropPage() {
  const { id = '' } = useParams();
  const library = useLibrary();
  const row = useOwnCrop(id);
  return (
    <Screen title={row ? `Change ${cropNoun(row.crop)}` : 'Change a crop'} back={pathToCrop(id)}>
      {!library || row === undefined ? (
        <Loading />
      ) : row === null ? (
        <EmptyState icon={Sprout} title="This is not one of your own crops">
          Only a crop that you added can be changed.
        </EmptyState>
      ) : (
        <>
          <PacketForm key={row.id} library={library} like={row.crop} name="" row={row} />
          <Removal row={row} />
        </>
      )}
    </Screen>
  );
}

function Removal({ row }: { row: CustomCrop }) {
  const leave = useLeave();
  const { state } = useLocation();
  const [isDeleting, setDeleting] = useState(false);
  const isInUse = useIsInUse(row.crop.id);
  const varieties = useOwnVarieties(row.crop.id);
  const { name } = row.crop;
  const remove = async () => {
    setDeleting(true);
    if (await saved(`${name} deleted`, deleteCrop(row, varieties ?? []))) {
      leave(state?.isOnPage ? 2 : 1, CROPS);
    } else setDeleting(false);
  };
  return (
    <Card title="Delete it">
      {isInUse ? (
        <InUse />
      ) : (
        <Button variant="destructive" disabled={isDeleting} onClick={() => void remove()}>
          Delete {cropNoun(row.crop)}
        </Button>
      )}
    </Card>
  );
}
