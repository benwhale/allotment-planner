import { Lock } from 'lucide-react';
import { useDeferredValue, useState } from 'react';
import { useNavigate } from 'react-router';
import { ScreenSheet, useSheet } from '@/app/shell';
import { CropTile } from '@/art';
import { varietyNameOf } from '@/domain/grow-list/words';
import { titleOf } from '@/domain/schedule';
import type { PassedOver, Placement } from '@/domain/suggest';
import type { ISODate } from '@/domain/types';
import { BedReasons } from '@/ui/BedReasons';
import { Button } from '@/ui/Button';
import { List, ListRow } from '@/ui/Card';
import type { Drafted } from '../draft/data';
import { Helpers } from '../draft/Helpers';
import { pathToBed, pathToPlanting } from '../draft/paths';
import { gapWords, placeWords, reasonsOf } from '../draft/words';
import type { BedYear } from './model';

export interface BedSheetProps {
  /** Undefined while no bed is open. */
  bed: BedYear | undefined;
  year: number;
  today: ISODate;
  drafted: Drafted | undefined;
  onClose: () => void;
  /** Opens a crop of the draft. */
  onCrop: (itemId: string) => void;
  /** Turns what is drafted for the bed into plans. */
  onUse?: ((placements: readonly Placement[], bedName: string) => void) | undefined;
  isSaving?: boolean;
}

/** A bed of the calendar in words: what grows there, what the draft has for it and what stays free. */
export function BedSheet({ bed, onClose, ...about }: BedSheetProps) {
  // While the sheet slides away it still says what it said.
  const [shown, setShown] = useState(bed);
  if (bed && bed !== shown) setShown(bed);
  return (
    <ScreenSheet
      open={bed !== undefined}
      onClose={onClose}
      title={shown ? `${shown.name} in ${about.year}` : ''}
    >
      {shown && <About key={shown.id} one={shown} onClose={onClose} {...about} />}
    </ScreenSheet>
  );
}

function About({
  one: { bed, name, rows, placements, gaps },
  year,
  today,
  drafted,
  onClose,
  onCrop,
  onUse,
  isSaving = false,
}: Omit<BedSheetProps, 'bed'> & { one: BedYear }) {
  const navigate = useNavigate();
  const { open } = useSheet();
  // It takes every other bed to know what suits a crop better, so the words are there first.
  const isDrawn = useDeferredValue(true, false);
  const isUnrecorded = drafted?.draft.beds.find((some) => some.bed.id === bed?.id)?.isUnrecorded;
  const isOver = year < Number(today.slice(0, 4));
  return (
    <div className="flex flex-col gap-3">
      {rows.length + placements.length > 0 ? (
        <List label={name}>
          {rows.map(({ id, kind, crop, title, words }) => (
            <ListRow
              key={id}
              picture={<CropTile crop={crop} />}
              title={title}
              detail={words}
              onSelect={() => {
                onClose();
                if (kind === 'tree') open({ kind: 'tree', id });
                else navigate(pathToPlanting(id));
              }}
            />
          ))}
          {drafted &&
            placements.map((placement) => (
              <PlacementRow
                key={placement.item.id}
                placement={placement}
                passed={isDrawn ? drafted.passedOver(placement.item.id) : null}
                names={drafted.names}
                onSelect={() => {
                  onClose();
                  onCrop(placement.item.id);
                }}
              />
            ))}
        </List>
      ) : (
        <p>{isOver ? `Nothing is on record for ${year}.` : `Nothing is planned for ${year}.`}</p>
      )}
      {drafted && bed && <Helpers drafted={drafted} bedId={bed.id} />}
      {gaps.map((gap) => (
        <p key={gap.from}>{gapWords(gap, today, true)}.</p>
      ))}
      {onUse && placements.length > 0 && (
        <Button
          block
          disabled={isSaving}
          onClick={() => {
            onClose();
            onUse(placements, name);
          }}
        >
          Use this bed
        </Button>
      )}
      {isUnrecorded && placements.length > 0 && (
        <p className="text-small">
          Nobody has noted what grew here before, so its rotation can’t be checked.
        </p>
      )}
      {bed && (
        <Button block variant="secondary" onClick={() => navigate(pathToBed(bed.id))}>
          {isUnrecorded ? 'Add what grew here' : 'Open the bed'}
        </Button>
      )}
    </div>
  );
}

function PlacementRow({
  placement,
  passed,
  names,
  onSelect,
}: {
  placement: Placement;
  passed: PassedOver | null;
  names: Drafted['names'];
  onSelect: () => void;
}) {
  const { crop, item, variety, place } = placement;
  const reasons = reasonsOf({ ...placement, passed }, names, 2);
  return (
    <ListRow
      picture={<CropTile crop={crop} />}
      title={titleOf(crop, varietyNameOf(item, variety))}
      detail={
        <>
          <BedReasons choice={{ ...reasons, roomWords: placeWords(placement) }} />
          {place.kept && (
            <span className="mt-1 flex items-center gap-1.5 font-semibold text-ink">
              <Lock aria-hidden className="size-4" />
              Kept here
            </span>
          )}
        </>
      }
      onSelect={onSelect}
    />
  );
}
