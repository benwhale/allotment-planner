import { LocateFixed, MapPin } from 'lucide-react';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { repo, usePlot } from '@/db';
import type { PlotLocation } from '@/domain/types';
import { isDemoHost } from '@/env';
import { type Place, searchPlaces } from '@/services/geocoding';
import { Button } from '@/ui/Button';
import { List, ListRow } from '@/ui/Card';
import { SearchField, TextField } from '@/ui/Fields';
import { Section } from '@/ui/Section';
import { showToast } from '@/ui/Toast';
import { parseCoordinates, unnamedLocation } from './coordinates';

const deviceZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

export function LocationSection() {
  const plot = usePlot();
  const [changing, setChanging] = useState(false);
  if (!plot) return null;

  const { location } = plot;
  // Kept out of the undo history, so that a removed location is really gone.
  const store = (next: PlotLocation | undefined) =>
    repo.update('plots', plot.id, { location: next }, 'Location', { undoable: false });
  const save = async (next: PlotLocation | undefined) => {
    await store(next);
    setChanging(false);
    showToast({
      title: next ? 'Location saved' : 'Location removed',
      action: { label: 'Undo', run: () => void store(location) },
    });
  };

  if (location && !changing) {
    return (
      <div className="flex flex-col gap-3">
        <p className="flex items-center gap-2">
          <MapPin aria-hidden className="size-5 shrink-0 text-leaf" />
          <span className="min-w-0">
            <span className="block font-semibold">{location.label ?? 'Your plot'}</span>
            <span className="block text-small text-ink-muted">
              {location.lat.toFixed(2)}, {location.lon.toFixed(2)}
            </span>
          </span>
        </p>
        <div className="flex flex-wrap gap-3">
          <Button variant="secondary" onClick={() => setChanging(true)}>
            Change
          </Button>
          <Button variant="quiet" onClick={() => void save(undefined)}>
            Remove
          </Button>
        </div>
      </div>
    );
  }
  return (
    <LocationPicker
      onPick={(l) => void save(l)}
      onCancel={location && (() => setChanging(false))}
    />
  );
}

function LocationPicker({
  onPick,
  onCancel,
}: {
  onPick: (location: PlotLocation) => void;
  onCancel?: () => void;
}) {
  return (
    <div className="flex flex-col gap-3">
      <p className="text-ink-muted">
        Used for local weather and frost dates.{' '}
        {isDemoHost(window.location.hostname)
          ? 'This demo forgets it when you close the page.'
          : 'It stays on your own devices, apart from a rough position sent to Open-Meteo for the weather.'}
      </p>
      <PlaceSearch onPick={onPick} />
      <DeviceLocation onPick={onPick} />
      <Section title="Type coordinates">
        <TypedCoordinates onPick={onPick} />
      </Section>
      {onCancel && (
        <Button variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
      )}
    </div>
  );
}

type Search =
  { state: 'idle' | 'searching' | 'failed' } | { state: 'found'; places: Place[]; name: string };

function PlaceSearch({ onPick }: { onPick: (location: PlotLocation) => void }) {
  const [text, setText] = useState('');
  const [search, setSearch] = useState<Search>({ state: 'idle' });

  useEffect(() => {
    const name = text.trim();
    if (name.length < 3) {
      setSearch({ state: 'idle' });
      return;
    }
    const abort = new AbortController();
    const timer = setTimeout(async () => {
      setSearch({ state: 'searching' });
      try {
        setSearch({ state: 'found', places: await searchPlaces(name, abort.signal), name });
      } catch {
        if (!abort.signal.aborted) setSearch({ state: 'failed' });
      }
    }, 350);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [text]);

  return (
    <div>
      <SearchField label="Village or town" value={text} onChange={setText} />
      <div role="status" className="pt-1 text-small text-ink-muted">
        {search.state === 'idle' && 'Search by name. Postcodes don’t work here.'}
        {search.state === 'searching' && 'Searching…'}
        {search.state === 'failed' &&
          'The search isn’t answering. Check your signal, or use one of the other ways below.'}
        {search.state === 'found' &&
          search.places.length === 0 &&
          `No UK place called “${search.name}”. Try a nearby town.`}
      </div>
      {search.state === 'found' && search.places.length > 0 && (
        <List label="Places">
          {search.places.map((place) => (
            <ListRow
              key={place.id}
              icon={MapPin}
              title={place.name}
              detail={place.detail}
              onSelect={() => onPick(place.location)}
            />
          ))}
        </List>
      )}
    </div>
  );
}

function DeviceLocation({ onPick }: { onPick: (location: PlotLocation) => void }) {
  const [state, setState] = useState<'idle' | 'finding' | 'denied' | 'failed'>('idle');
  // Finding a position can take a while, and must not overrule a town picked in the meantime.
  const isShown = useRef(false);
  useEffect(() => {
    isShown.current = true;
    return () => {
      isShown.current = false;
    };
  }, []);
  const find = () => {
    if (!('geolocation' in navigator)) {
      setState('failed');
      return;
    }
    setState('finding');
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (!isShown.current) return;
        onPick(unnamedLocation(coords.latitude, coords.longitude, deviceZone()));
      },
      (e) => setState(e.code === e.PERMISSION_DENIED ? 'denied' : 'failed'),
      { timeout: 15_000, maximumAge: 600_000 },
    );
  };
  return (
    <div className="flex flex-col gap-1">
      <Button variant="secondary" icon={LocateFixed} onClick={find} disabled={state === 'finding'}>
        {state === 'finding' ? 'Finding you…' : 'I’m at the plot now'}
      </Button>
      {(state === 'denied' || state === 'failed') && (
        <p role="alert" className="text-small text-alert">
          {state === 'denied'
            ? 'Location is turned off for this site. Search for a town instead.'
            : 'Your position could not be found. Search for a town instead.'}
        </p>
      )}
    </div>
  );
}

function TypedCoordinates({ onPick }: { onPick: (location: PlotLocation) => void }) {
  const [text, setText] = useState('');
  const [error, setError] = useState<string>();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const found = parseCoordinates(text);
    if (!found) {
      setError('Type latitude then longitude, with a comma between them.');
      return;
    }
    onPick(unnamedLocation(found.lat, found.lon, deviceZone()));
  };
  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <TextField
        label="Latitude, longitude"
        hint="As copied from a map app"
        value={text}
        error={error}
        autoComplete="off"
        onChange={(e) => {
          setText(e.target.value);
          setError(undefined);
        }}
      />
      <Button type="submit" variant="secondary">
        Use these
      </Button>
    </form>
  );
}
