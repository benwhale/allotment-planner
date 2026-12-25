import { useState } from 'react';
import { saved, useSaving } from '@/app/shell';
import type { ISODate, Note } from '@/domain/types';
import { Button } from '@/ui/Button';
import { LongTextField } from '@/ui/Fields';
import type { JournalRecords, Place } from '../model/entries';
import { type PhotoDraft, saveNote } from '../writes';
import { PhotoField } from './PhotoField';
import { DayField, PlaceField } from './parts';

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
  const [text, setText] = useState(before?.text ?? '');
  const [place, setPlace] = useState<Place | null>(known ?? placeOf(before));
  const [date, setDate] = useState(before?.date ?? today);
  const [photos, setPhotos] = useState<PhotoDraft[]>(
    (before?.photoIds ?? []).map((id) => ({ id })),
  );
  const [isSaving, saveOnce, letAgain] = useSaving();
  const isEmpty = text.trim() === '' && photos.length === 0;
  const save = async () => {
    const said = before ? 'Note changed' : 'Note saved';
    const draft = { date, text: text.trim(), place, photos };
    const isDone = await saved(said, saveNote(said, draft, before));
    letAgain();
    if (isDone) onDone();
  };
  return (
    <div className="flex flex-col gap-5">
      <LongTextField
        label="What do you want to remember?"
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <PhotoField value={photos} onChange={setPhotos} />
      {!known && (
        <PlaceField value={place} anywhere="The whole plot" journal={journal} onChange={setPlace} />
      )}
      <DayField label="Date" value={date} today={today} onChange={setDate} />
      <Button disabled={isSaving || isEmpty || date > today} onClick={() => saveOnce(save)}>
        Save note
      </Button>
    </div>
  );
}

export const placeOf = (
  row: { bedId?: string | undefined; treeId?: string | undefined } | undefined,
): Place | null =>
  row?.treeId ? { treeId: row.treeId } : row?.bedId ? { bedId: row.bedId } : null;
