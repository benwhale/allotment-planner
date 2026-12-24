import { RotateCcw } from 'lucide-react';
import { useMemo } from 'react';
import { useNavigate } from 'react-router';
import { cropNoun } from '@/domain/schedule';
import type { Crop, Variety } from '@/domain/types';
import { Button } from '@/ui/Button';
import { List, ListRow } from '@/ui/Card';
import { Dialog } from '@/ui/Dialog';
import { Loading } from '@/ui/EmptyState';
import { Stamp } from '@/ui/Stamp';
import { type Library, useRecords } from '../data';
import { type BedChoice, bedsFor } from '../model/beds';
import { pathToPlant } from '../paths';

/** Which bed a crop goes in, those that suit it best first. It leads to the bed's planting form. */
export function BedChooser({
  library,
  crop,
  variety,
  onClose,
}: {
  library: Library;
  crop: Crop;
  variety: Variety | undefined;
  onClose: () => void;
}) {
  const { catalogue, frost, today } = library;
  const navigate = useNavigate();
  const records = useRecords(catalogue);
  const beds = useMemo(
    () => records && bedsFor({ crop, variety }, records, frost, today),
    [records, crop, variety, frost, today],
  );
  // In place of this question, so that Back from the bed leads to the page of the crop.
  const plantIn = ({ bed }: BedChoice) =>
    navigate(pathToPlant(bed.id, crop.id, variety?.id), { replace: true });
  return (
    <Dialog
      open
      onClose={onClose}
      title={`Where will the ${cropNoun(crop)} go?`}
      actions={
        beds?.length === 0 && (
          <Button onClick={() => navigate('/plot', { replace: true })}>Go to the plot</Button>
        )
      }
    >
      {!beds ? (
        <Loading />
      ) : beds.length === 0 ? (
        <p>There are no beds on your plot yet. Draw one first.</p>
      ) : (
        <List label="Beds">
          {beds.map((choice) => (
            <ListRow
              key={choice.bed.id}
              title={choice.bed.name}
              detail={
                <>
                  {choice.roomWords}
                  {choice.rotationWords && (
                    <span className="mt-1 block">
                      <Stamp
                        tone={choice.rotation === 'avoid' ? 'today' : 'soon'}
                        icon={RotateCcw}
                        detail={choice.rotationWords}
                      >
                        Too soon.
                      </Stamp>
                    </span>
                  )}
                </>
              }
              onSelect={() => plantIn(choice)}
            />
          ))}
        </List>
      )}
    </Dialog>
  );
}
