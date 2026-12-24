import { useDeferredValue, useMemo, useState } from 'react';
import { asName, searchCrops } from '@/data/crops';
import { titleOf } from '@/domain/schedule';
import type { Crop } from '@/domain/types';
import { Button } from '@/ui/Button';
import { List, ListRow } from '@/ui/Card';
import { SearchField } from '@/ui/Fields';
import { type Suggestion, suggestionsFor } from '../model/find';
import type { Named } from '../paths';
import { CropTile } from './CropTile';

/**
 * What the packet is of. Whatever is printed on it will do, in any order. A variety that nobody has
 * heard of still belongs to some crop, so that is asked next.
 */
export function Finder({
  crops,
  onPick,
}: {
  crops: readonly Crop[];
  onPick: (named: Named) => void;
}) {
  const [typed, setTyped] = useState('');
  const wanted = useDeferredValue(typed);
  const found = useMemo(() => suggestionsFor(crops, wanted), [crops, wanted]);
  const name = asName(wanted.trim());
  return (
    <>
      <SearchField
        label="What does it say on the packet?"
        placeholder="A variety or a crop"
        value={typed}
        onChange={setTyped}
      />
      {!name && <p>Type a few letters of the variety or the crop, such as “nantes” or “leek”.</p>}
      {found.length > 0 && <Suggestions suggestions={found} onPick={onPick} />}
      {name && found.length === 0 && (
        <p>
          The library has no “{name}”. That is fine: say which crop it is, and it goes in under that
          name.
        </p>
      )}
      {name && (
        <Button
          variant={found.length > 0 ? 'quiet' : 'primary'}
          className={found.length > 0 ? '-ml-4 self-start' : 'self-start'}
          onClick={() => onPick({ variety: name })}
        >
          {found.length === 0
            ? 'Choose its crop'
            : found.length === 1
              ? 'Not this one'
              : 'None of these'}
        </Button>
      )}
    </>
  );
}

/** Which crop a variety belongs to, when the library does not know it. */
export function CropFinder({
  crops,
  varietyName,
  onPick,
}: {
  crops: readonly Crop[];
  varietyName: string;
  onPick: (named: Named) => void;
}) {
  const [typed, setTyped] = useState('');
  const wanted = useDeferredValue(typed);
  const found = useMemo(
    () => (wanted.trim() ? searchCrops(crops, wanted).map(({ crop }) => crop) : crops),
    [crops, wanted],
  );
  return (
    <>
      <p className="text-lead">Which crop is ‘{varietyName}’?</p>
      <SearchField label="Find its crop" value={typed} onChange={setTyped} />
      {found.length === 0 && <p>No crop matches “{wanted.trim()}”.</p>}
      <List label="Crops">
        {found.map((crop) => (
          <ListRow
            key={crop.id}
            picture={<CropTile crop={crop} />}
            title={crop.name}
            onSelect={() => onPick({ crop: crop.id, variety: varietyName })}
          />
        ))}
      </List>
    </>
  );
}

function Suggestions({
  suggestions,
  onPick,
}: {
  suggestions: readonly Suggestion[];
  onPick: (named: Named) => void;
}) {
  return (
    <List label="What it may be">
      {suggestions.map(({ crop, varietyName, isNew }) => (
        <ListRow
          key={`${crop.id} ${varietyName}`}
          picture={<CropTile crop={crop} />}
          title={titleOf(crop, varietyName)}
          detail={isNew && 'Not in the library yet, so it goes in as you typed it.'}
          onSelect={() => onPick({ crop: crop.id, variety: varietyName })}
        />
      ))}
    </List>
  );
}
