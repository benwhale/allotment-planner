import { useEffect, useMemo, useRef, useState } from 'react';
import { saved, useSaving } from '@/app/shell';
import { builtInProblems, problemById } from '@/data/problems';
import { capital } from '@/domain/reasons';
import { cropNoun } from '@/domain/schedule';
import type { Placed } from '@/domain/tasks';
import type { Crop, ISODate, Problem, ProblemLog } from '@/domain/types';
import type { PhotoDraft } from '@/services/photos/drafts';
import { PhotoField, usePhotoDrafts } from '@/services/photos/PhotoField';
import { Button } from '@/ui/Button';
import { List, ListRow } from '@/ui/Card';
import { Loading } from '@/ui/EmptyState';
import { LongTextField, SearchField, SelectField, SwitchRow } from '@/ui/Fields';
import { plural } from '@/ui/format';
import { SegmentedControl } from '@/ui/SegmentedControl';
import { isGrowing, usePlaced, writable } from '../data';
import { type JournalRecords, type Place, SEVERITY } from '../model/entries';
import { harmOf, likelyNow, searchProblems, soilWords } from '../model/problems';
import { saveProblem } from '../writes';
import { useDraftField, useFormDraft } from './form-draft';
import { placeOf } from './NoteForm';
import { AlsoField, DayField, elsewhere, PlaceField } from './parts';

interface Named {
  title: string;
  problem: Problem | undefined;
}

/** Logs a problem: a photo, what it is, and how bad. Or changes one that was logged. */
export function ProblemForm({
  journal,
  today,
  place: known,
  before,
  onDone,
}: {
  journal: JournalRecords;
  today: ISODate;
  place?: Place;
  before?: ProblemLog;
  onDone: () => void;
}) {
  const plot = usePlaced();
  const kept = useFormDraft('problem', known, !before);
  const [place, setPlace] = useDraftField<Place | null>(kept, 'place', known ?? placeOf(before));
  const drafts = usePhotoDrafts(
    useDraftField<PhotoDraft[]>(
      kept,
      'photos',
      (before?.photoIds ?? []).map((id) => ({ id })),
    ),
  );
  const { photos, hadPhotos } = drafts;
  const [named, setNamed] = useDraftField<Named | null>(
    kept,
    'named',
    before ? { title: before.title, problem: problemById(before.problemId ?? '') } : null,
  );
  const [severity, setSeverity] = useDraftField<ProblemLog['severity']>(
    kept,
    'severity',
    before?.severity ?? 1,
  );
  const [asked, setAsked] = useDraftField<string | undefined>(
    kept,
    'asked',
    // One that was logged for the bed as a whole stays that way.
    before && (before.plantingId ?? ''),
  );
  const [notes, setNotes] = useDraftField(kept, 'notes', before?.notes ?? '');
  const [also, setAlso] = useDraftField<Place[]>(kept, 'also', []);
  const [date, setDate] = useDraftField(kept, 'date', before?.date ?? today);
  const [isOver, setIsOver] = useState(before?.resolvedAt !== undefined);
  const [isSaving, saveOnce, letAgain] = useSaving();

  // Picked from far down a list, so what comes up in its place starts from its title.
  const top = useRef<HTMLHeadingElement>(null);
  const isPicked = named !== null && named.problem?.id !== before?.problemId;
  useEffect(() => {
    if (!isPicked) return;
    top.current?.focus({ preventScroll: true });
    top.current?.scrollIntoView({ block: 'center' });
  }, [isPicked]);

  const plants = useMemo(
    () =>
      place && 'bedId' in place
        ? plantsIn(plot?.placed ?? [], place.bedId, before?.plantingId)
        : [],
    [plot, place, before?.plantingId],
  );
  const tree = place && 'treeId' in place && journal.trees.find(({ id }) => id === place.treeId);
  const treeCrop = tree ? journal.library.crop(tree.cropId ?? '') : undefined;
  const crops: Crop[] = treeCrop ? [treeCrop] : plants.map(({ ctx }) => ctx.crop);
  if (!plot) return <Loading />;

  const placeField = !known && (
    <PlaceField
      value={place}
      anywhere="Choose a bed or tree"
      journal={journal}
      onChange={(next) => {
        setPlace(next);
        setAsked(undefined);
      }}
    />
  );
  const photoField = <PhotoField drafts={drafts} />;
  if (!named) {
    return (
      <div className="flex flex-col gap-5">
        {photoField}
        {placeField}
        <Picker crops={crops} today={today} onPick={setNamed} />
      </div>
    );
  }

  const { problem, title } = named;
  // The only crop there now that gets it is the one that has it.
  const usual = place ? hostIn(place, problem, plants) : undefined;
  const plantingId = (asked ?? usual) || undefined;
  const save = async () => {
    if (!place) return;
    const others = elsewhere(place, also).map((other) => ({
      place: other,
      // Somebody said that it is the bed as a whole, so it is there as well.
      plantingId: asked === '' ? undefined : hostIn(other, problem, plot.placed),
    }));
    const said = before
      ? `${title}: changed`
      : others.length > 0
        ? `${title}: logged in ${plural(others.length + 1, 'place')}`
        : `${title}: logged`;
    const draft = {
      date,
      title,
      severity,
      problemId: problem?.id,
      plantingId,
      notes: notes.trim() || undefined,
      place,
      also: others,
      photos,
      hadPhotos,
      isOver,
    };
    const isDone = await saved(said, saveProblem(said, draft, today, before));
    letAgain();
    if (!isDone) return;
    kept.clear();
    onDone();
  };
  return (
    <div className="flex flex-col gap-5">
      <div>
        <h3 ref={top} tabIndex={-1} className="text-lead font-semibold outline-none">
          {title}
        </h3>
        {problem && (
          <>
            <p className="mt-1">{problem.signs}</p>
            <p className="mt-2 font-semibold">What to do</p>
            <p>{problem.whatToDo}</p>
            <p className="mt-2 empty:hidden">
              {place && 'bedId' in place && soilWords(problem, date)}
            </p>
          </>
        )}
        <Button variant="quiet" className="-ml-4" onClick={() => setNamed(null)}>
          It’s something else
        </Button>
      </div>
      {placeField}
      {!before && place && (
        <AlsoField
          place={place}
          value={elsewhere(place, also)}
          journal={journal}
          onChange={setAlso}
        />
      )}
      <SegmentedControl
        label="How bad is it?"
        showLabel
        value={`${severity}`}
        options={([1, 2, 3] as const).map((n) => ({ value: `${n}`, label: SEVERITY[n] }))}
        onChange={(n) => setSeverity(Number(n) as ProblemLog['severity'])}
      />
      {plants.length > 0 && (
        <SelectField
          label="On which plants"
          value={plantingId ?? ''}
          options={[
            { value: '', label: 'The bed as a whole' },
            ...plants.map((one) => ({
              value: one.planting.id,
              label: `${capital(cropNoun(one.ctx.crop))}${isGrowing(one) ? '' : ', cleared'}`,
            })),
          ]}
          onChange={setAsked}
        />
      )}
      {photoField}
      <LongTextField
        label="Notes"
        rows={2}
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
      />
      {before && (
        <SwitchRow
          label="It is over"
          detail="It stays in the journal, and in what the rotation knows."
          checked={isOver}
          onChange={setIsOver}
        />
      )}
      <DayField label="Seen on" value={date} today={today} onChange={setDate} />
      <Button
        disabled={isSaving || drafts.isBusy || !place || date > today}
        onClick={() => saveOnce(save)}
      >
        {before ? 'Save changes' : 'Log problem'}
      </Button>
      {!place && <p className="text-small">Say where it is first.</p>}
    </div>
  );
}

/** The only crop that grows there now and gets it. */
function hostIn(
  place: Place,
  problem: Problem | undefined,
  placed: readonly Placed[],
): string | undefined {
  if (!('bedId' in place)) return undefined;
  const hosts = placed.filter(
    (one) =>
      one.planting.bedId === place.bedId &&
      isGrowing(one) &&
      (!problem || harmOf(problem, one.ctx.crop) > 0),
  );
  return hosts.length === 1 ? hosts[0]?.planting.id : undefined;
}

/** With the one that the entry was about, however long that has been gone. */
function plantsIn(placed: readonly Placed[], bedId: string, about: string | undefined): Placed[] {
  const here = placed.filter(({ planting }) => planting.bedId === bedId);
  const found = writable(here);
  const other = here.find(({ planting }) => planting.id === about);
  return other && !found.includes(other) ? [...found, other] : found;
}

/** What is likely there at this time of the year, and a search through all the others. */
function Picker({
  crops,
  today,
  onPick,
}: {
  crops: readonly Crop[];
  today: ISODate;
  onPick: (named: Named) => void;
}) {
  const [query, setQuery] = useState('');
  const isSearching = query.trim() !== '';
  const found = isSearching
    ? searchProblems(builtInProblems, query)
    : likelyNow(builtInProblems, crops, today);
  const label = isSearching ? 'Found' : 'Likely now';
  return (
    <div className="flex flex-col gap-3">
      <SearchField
        label="Search all problems"
        placeholder="Name it, or say what you see"
        value={query}
        onChange={setQuery}
      />
      {found.length > 0 && (
        <div>
          <h3 className="text-lead font-semibold">{label}</h3>
          <List label={label}>
            {found.map((problem) => (
              <ListRow
                key={problem.id}
                title={problem.name}
                detail={problem.signs}
                onSelect={() => onPick({ title: problem.name, problem })}
              />
            ))}
          </List>
        </div>
      )}
      {isSearching ? (
        <Button
          variant="secondary"
          onClick={() => onPick({ title: capital(query.trim()), problem: undefined })}
        >
          Log it as “{capital(query.trim())}”
        </Button>
      ) : (
        <Button
          variant="quiet"
          className="-ml-4 self-start"
          onClick={() => onPick({ title: 'Something else', problem: undefined })}
        >
          I don’t know what it is
        </Button>
      )}
    </div>
  );
}
