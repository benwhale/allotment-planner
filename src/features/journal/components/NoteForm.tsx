import { saved, useSaving } from '@/app/shell';
import type { ISODate, Note } from '@/domain/types';
import type { PhotoDraft } from '@/services/photos/drafts';
import { PhotoField, usePhotoDrafts } from '@/services/photos/PhotoField';
import { Button } from '@/ui/Button';
import { LongTextField } from '@/ui/Fields';
import { plural } from '@/ui/format';
import type { JournalRecords, Place } from '../model/entries';
import { saveNote } from '../writes';
import { useDraftField, useFormDraft } from './form-draft';
import { AlsoField, DayField, elsewhere, PlaceField } from './parts';

/** Writes a note, or changes one. In the sheet of a bed or tree the place is settled. */
export function NoteForm({
  journal,
  today,
  place: known,
  before,
  onDone,
}: {
  journal: JournalRecords;
  today: ISODate;
  place?: Place;
  before?: Note;
  onDone: () => void;
}) {
  const kept = useFormDraft('note', known, !before);
  const [text, setText] = useDraftField(kept, 'text', before?.text ?? '');
  const [place, setPlace] = useDraftField<Place | null>(kept, 'place', known ?? placeOf(before));
  const [also, setAlso] = useDraftField<Place[]>(kept, 'also', []);
  const [date, setDate] = useDraftField(kept, 'date', before?.date ?? today);
  const drafts = usePhotoDrafts(
    useDraftField<PhotoDraft[]>(
      kept,
      'photos',
      (before?.photoIds ?? []).map((id) => ({ id })),
    ),
  );
  const { photos, hadPhotos } = drafts;
  const [isSaving, saveOnce, letAgain] = useSaving();
  const isEmpty = text.trim() === '' && photos.length === 0;
  const save = async () => {
    const others = elsewhere(place, also);
    const said = before
      ? 'Note changed'
      : others.length > 0
        ? `Note saved in ${plural(others.length + 1, 'place')}`
        : 'Note saved';
    const draft = { date, text: text.trim(), place, also: others, photos, hadPhotos };
    const isDone = await saved(said, saveNote(said, draft, before));
    letAgain();
    if (!isDone) return;
    kept.clear();
    onDone();
  };
  return (
    <div className="flex flex-col gap-5">
      <LongTextField
        label="What do you want to remember?"
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <PhotoField drafts={drafts} />
      {!known && (
        <PlaceField value={place} anywhere="The whole plot" journal={journal} onChange={setPlace} />
      )}
      {!before && place && (
        <AlsoField
          place={place}
          value={elsewhere(place, also)}
          journal={journal}
          onChange={setAlso}
        />
      )}
      <DayField label="Date" value={date} today={today} onChange={setDate} />
      <Button
        disabled={isSaving || drafts.isBusy || isEmpty || date > today}
        onClick={() => saveOnce(save)}
      >
        Save note
      </Button>
    </div>
  );
}

export const placeOf = (
  row: { bedId?: string | undefined; treeId?: string | undefined } | undefined,
): Place | null =>
  row?.treeId ? { treeId: row.treeId } : row?.bedId ? { bedId: row.bedId } : null;
