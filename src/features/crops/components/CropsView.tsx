import { Search } from 'lucide-react';
import { useDeferredValue, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { startWords, titleOf } from '@/domain/schedule';
import { Button } from '@/ui/Button';
import { Card, List, ListRow } from '@/ui/Card';
import { EmptyState, Loading } from '@/ui/EmptyState';
import { SearchField } from '@/ui/Fields';
import { SegmentedControl } from '@/ui/SegmentedControl';
import { type Library, useLibrary } from '../data';
import { cropGroups, type Show, showFrom, showsOf } from '../model/list';
import { pathToCrop, pathToNewCrop } from '../paths';
import { CropTile } from './CropTile';

/** The crop library, as a view of Plan. What it shows is kept in the address, for the way back. */
export function CropsView() {
  const library = useLibrary();
  return library ? <CropList library={library} /> : <Loading />;
}

function CropList({ library }: { library: Library }) {
  const { catalogue, frost, today } = library;
  const navigate = useNavigate();
  const { kept, keep } = useKept();
  const [search, setSearch] = useState(kept.get('q') ?? '');
  const show = showFrom(kept.get('show'), catalogue);
  const type = (text: string) => {
    setSearch(text);
    keep('q', text);
  };

  const shown = useDeferredValue(search);
  const groups = useMemo(
    () => cropGroups(catalogue, { show, search: shown }, frost, today),
    [catalogue, show, shown, frost, today],
  );
  const name = shown.trim();
  return (
    <div className="flex flex-col gap-4">
      <SearchField label="Find a crop or variety" value={search} onChange={type} />
      {!name && (
        <SegmentedControl<Show>
          label="Kind of crop"
          value={show}
          options={showsOf(catalogue)}
          onChange={(next) => keep('show', next === 'all' ? '' : next)}
        />
      )}
      {groups.length === 0 ? (
        <EmptyState
          icon={Search}
          title={name ? `Nothing matches “${name}”` : 'Nothing to start just now'}
          action={
            name && (
              <Button onClick={() => navigate(pathToNewCrop(name))}>Add it as your own crop</Button>
            )
          }
        >
          {name
            ? 'Try part of the name, or add it from what the seed packet says.'
            : 'Look through all the crops to see when each one starts.'}
        </EmptyState>
      ) : (
        <>
          {groups.map(({ title, entries }) => (
            <Card key={title} title={title}>
              <List label={title}>
                {entries.map(({ crop, variety, start }) => (
                  <ListRow
                    key={`${crop.id} ${variety?.id ?? ''}`}
                    picture={<CropTile crop={crop} />}
                    title={titleOf(crop, variety?.name)}
                    detail={startWords(crop, start, today)}
                    onSelect={() => navigate(pathToCrop(crop.id, { variety: variety?.id }))}
                  />
                ))}
              </List>
            </Card>
          ))}
          <Button
            variant="secondary"
            className="self-start"
            onClick={() => navigate(pathToNewCrop(name))}
          >
            Add your own crop
          </Button>
        </>
      )}
    </div>
  );
}

/** Choices that are kept in the address, so that the way back finds them again. */
function useKept() {
  const [kept, setKept] = useSearchParams();
  // What is on the screen follows the address a moment later, so the next choice goes by this.
  const latest = useRef(kept);
  const keep = (key: 'q' | 'show', value: string) => {
    const next = new URLSearchParams(latest.current);
    if (value) next.set(key, value);
    else next.delete(key);
    latest.current = next;
    setKept(next, { replace: true });
  };
  return { kept, keep };
}
