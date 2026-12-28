import { useState } from 'react';
import {
  askFor,
  isCounted,
  MOST,
  plantsEach,
  sownAgain,
  stepFor,
} from '@/domain/grow-list/numbers';
import { besideNumberWords, whenWords } from '@/domain/grow-list/words';
import { usualMonths } from '@/domain/schedule';
import { isForBeds } from '@/domain/spacing';
import type { Crop } from '@/domain/types';
import { useHousehold } from '@/services/plan';
import { Button } from '@/ui/Button';
import { Dialog } from '@/ui/Dialog';
import { SelectField, Stepper, SwitchRow, TextField } from '@/ui/Fields';
import { MonthField } from '@/ui/MonthField';
import { SegmentedControl } from '@/ui/SegmentedControl';
import type { Library } from '../data';
import {
  type Amount,
  answerTo,
  askedIn,
  type Draft,
  draftOf,
  type Item,
  TYPED,
  type When,
} from '../model/want';
import { successionWords } from '../model/words';
import { CautionStamp } from './CautionStamp';

/** When a crop on the grow list is started, how, which variety, and how much of it. */
export function WantDialog({
  library: { catalogue, frost, today },
  crop,
  item,
  title = 'When and how much',
  onSave,
  onSaved,
  onClose,
}: {
  library: Library;
  crop: Crop;
  item: Item;
  title?: string;
  /** Returns whether it is saved. */
  onSave: (fields: Item) => Promise<boolean>;
  onSaved: () => void;
  onClose: () => void;
}) {
  const now = { frost, today };
  const [draft, setDraft] = useState<Draft>(() =>
    draftOf(item, { crop, variety: catalogue.variety(crop.id, item.varietyId) }, now),
  );
  const change = (part: Partial<Draft>) => setDraft((before) => ({ ...before, ...part }));
  const { fields, outlook, problem, caution, hint } = answerTo(draft, item, crop, now);
  const variety = crop.varieties.find((v) => v.id === fields.varietyId);
  const method = crop.methods.find((m) => m.id === draft.methodId);

  const household = useHousehold();
  const asked = askedIn(draft);
  const plants = isCounted(crop) ? plantsEach(crop, asked, household) : null;
  const [isSaving, setSaving] = useState(false);
  const save = async () => {
    setSaving(true);
    if (await onSave(fields)) onSaved();
    else setSaving(false);
  };
  return (
    <Dialog
      open
      onClose={onClose}
      title={title}
      actions={
        <Button disabled={isSaving || Boolean(problem)} onClick={() => void save()}>
          Save
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        <SegmentedControl<When>
          label="When to start"
          value={draft.when}
          options={[
            { value: 'best', label: 'Best time' },
            { value: 'month', label: 'A month' },
            { value: 'day', label: 'A day' },
          ]}
          onChange={(when) => change({ when })}
        />
        {draft.when === 'month' && (
          <MonthField
            label="Start in"
            value={draft.month}
            usual={usualMonths({ crop, variety, method }, frost, today)}
            onChange={(month) => change({ month })}
          />
        )}
        {draft.when === 'day' && (
          <TextField
            type="date"
            label="Start on"
            error={problem}
            min={today}
            value={draft.day}
            onChange={(e) => change({ day: e.target.value })}
          />
        )}
        {!problem && (
          <p>
            {whenWords(crop, outlook, today)}
            {outlook.seasonYear !== item.seasonYear &&
              ` That makes it a crop for ${outlook.seasonYear}.`}
          </p>
        )}
        {caution && <CautionStamp {...caution} />}
        {crop.methods.length > 1 && (
          <SelectField
            label="How to start it"
            value={draft.methodId}
            options={[
              { value: '', label: 'As suits the time' },
              ...crop.methods.map(({ id, label }) => ({ value: id, label })),
            ]}
            onChange={(methodId) => change({ methodId })}
          />
        )}
        <SelectField
          label="Variety"
          hint={hint}
          value={draft.varietyId}
          options={[
            { value: '', label: 'Any variety' },
            ...(item.varietyName && !item.varietyId
              ? [{ value: TYPED, label: item.varietyName }]
              : []),
            ...crop.varieties.map(({ id, name }) => ({ value: id, label: name })),
          ]}
          onChange={(varietyId) => change({ varietyId })}
        />
        {isForBeds(crop) && (
          <div className="flex flex-col gap-1">
            {plants === null ? (
              <SegmentedControl<Amount>
                label="How much"
                showLabel
                value={draft.amount}
                options={[
                  { value: 'little', label: 'A little' },
                  { value: 'some', label: 'Some' },
                  { value: 'lots', label: 'A lot' },
                ]}
                onChange={(amount) => change({ amount })}
              />
            ) : (
              <Stepper
                label={draft.succession ? 'Plants each time' : 'Plants'}
                value={plants}
                min={1}
                max={MOST}
                step={stepFor(plants)}
                onChange={(next) =>
                  change({ plants: askFor(crop, next, asked, household).plants, amount: 'some' })
                }
              />
            )}
            <p className="text-small empty:hidden">{besideNumberWords(crop, asked, household)}</p>
          </div>
        )}
        {crop.succession && (
          <SwitchRow
            label="Keep it coming"
            detail={successionWords(crop)}
            checked={draft.succession}
            onChange={(isAgain) =>
              change({ ...sownAgain(crop, asked, isAgain), succession: isAgain })
            }
          />
        )}
      </div>
    </Dialog>
  );
}
