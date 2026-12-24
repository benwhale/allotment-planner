import { RotateCcw, TriangleAlert } from 'lucide-react';
import { type ReactNode, useMemo } from 'react';
import { useNavigate } from 'react-router';
import { nextSeason, outlookFor } from '@/domain/grow-list';
import { type BedChoice, bedsFor, type Suits, type Wanted } from '@/domain/grow-list/beds';
import { cropNoun, firstStage, methodOf } from '@/domain/schedule';
import type { Crop, GrowItem, Planting, Variety } from '@/domain/types';
import { Button } from '@/ui/Button';
import { List, ListRow } from '@/ui/Card';
import { Dialog } from '@/ui/Dialog';
import { Loading } from '@/ui/EmptyState';
import { More } from '@/ui/More';
import { Stamp } from '@/ui/Stamp';
import { type Library, useRecords } from '../data';
import { groundWords } from '../model/want';
import { pathToPlant } from '../paths';

/**
 * Which bed a crop goes in, at the time that the grow list says or else at the best one. The beds
 * that suit it best come first, each with its reasons. It leads to the bed's planting form, where
 * everything can still be changed.
 */
export function BedChooser({
  library,
  crop,
  variety,
  item,
  moving,
  onClose,
}: {
  library: Library;
  crop: Crop;
  /** The one that was picked, for a crop whose variety the list leaves open. */
  variety: Variety | undefined;
  /** What the grow list says about it. */
  item: GrowItem | null;
  /** It is planned for a bed already, and goes to another one. */
  moving: Planting | null;
  onClose: () => void;
}) {
  const { catalogue, frost, today } = library;
  const navigate = useNavigate();
  const records = useRecords(catalogue);
  const wanted = useMemo((): Wanted => {
    const wish = moving ? plannedAs(moving, crop) : item;
    if (!wish) return { crop, variety, seasonYear: nextSeason({ crop, variety }, frost, today) };
    const { start, methodId, seasonYear, varietyId } = wish;
    return {
      crop,
      variety: catalogue.variety(crop.id, varietyId) ?? (moving ? undefined : variety),
      start,
      methodId,
      seasonYear,
    };
  }, [catalogue, crop, variety, item, moving, frost, today]);
  const beds = useMemo(() => {
    if (!records) return undefined;
    // It and its repeat sowings make way for themselves.
    const plantings = records.plantings.filter((row) => !moving || !isSameSeries(row, moving));
    return bedsFor(wanted, { ...records, plantings }, frost, today).filter(
      ({ bed }) => bed.id !== moving?.bedId,
    );
  }, [records, wanted, moving, frost, today]);
  const outlook = useMemo(() => outlookFor(wanted, wanted, frost, today), [wanted, frost, today]);

  // In place of this question, so that Back from the bed leads to the page of the crop.
  const plantIn = ({ bed }: BedChoice) =>
    navigate(
      pathToPlant(bed.id, crop.id, {
        variety: moving ? undefined : variety?.id,
        item: item?.id,
        planting: moving?.id,
      }),
      { replace: true },
    );
  const rows = (suits: Suits) =>
    beds
      ?.filter((choice) => choice.suits === suits)
      .map((choice) => (
        <BedRow key={choice.bed.id} choice={choice} onSelect={() => plantIn(choice)} />
      )) ?? [];
  const [good, possible, poor] = [rows('good'), rows('possible'), rows('poor')];
  const isAnyGood = good.length + possible.length > 0;
  // One that has lost its bed has nowhere to move from.
  const isMove = Boolean(moving?.bedId);
  return (
    <Dialog
      open
      onClose={onClose}
      title={`Where will the ${cropNoun(crop)} ${isMove ? 'move to' : 'go'}?`}
      actions={
        beds?.length === 0 && (
          <Button onClick={() => navigate('/plot', { replace: true })}>Go to the plot</Button>
        )
      }
    >
      {!beds ? (
        <Loading />
      ) : beds.length === 0 ? (
        <p>
          {isMove
            ? 'There is no other bed on your plot yet. Draw one first.'
            : 'There are no beds on your plot yet. Draw one first.'}
        </p>
      ) : (
        <div className="flex flex-col gap-4">
          <p>
            {outlook.words}. {groundWords(crop, outlook, today)}
          </p>
          <Group title="Good places">{good}</Group>
          <Group title="Could work">{possible}</Group>
          {isAnyGood && poor.length > 0 ? (
            <More label={`Show ${poor.length} that are better left`}>
              <Group title="Better not">{poor}</Group>
            </More>
          ) : (
            <Group title="Better not">{poor}</Group>
          )}
        </div>
      )}
    </Dialog>
  );
}

/** What a planned planting asks for, in the words of the grow list. */
function plannedAs(
  { plan, methodId, seasonYear, varietyId }: Planting,
  crop: Crop,
): Pick<GrowItem, 'start' | 'methodId' | 'seasonYear' | 'varietyId'> {
  return { start: plan[firstStage(methodOf(crop, methodId))], methodId, seasonYear, varietyId };
}

const isSameSeries = (a: Planting, b: Planting) =>
  a.id === b.id ||
  (a.successionGroupId !== undefined && a.successionGroupId === b.successionGroupId);

function Group({ title, children }: { title: string; children: ReactNode[] }) {
  if (children.length === 0) return null;
  return (
    <section>
      <h3 className="border-t-(length:--stroke) border-rule pt-3 pb-1 font-display text-lead">
        {title}
      </h3>
      <List label={title}>{children}</List>
    </section>
  );
}

function BedRow({ choice, onSelect }: { choice: BedChoice; onSelect: () => void }) {
  const { bed, roomWords, goodWords, warnings } = choice;
  return (
    <ListRow
      title={bed.name}
      detail={
        <>
          {[roomWords, ...goodWords].filter(Boolean).join(' ')}
          {warnings.map(({ id, level, title, detail }) => (
            <span key={id} className="mt-1 block">
              <Stamp
                tone={level === 'avoid' ? 'today' : 'soon'}
                icon={id === 'rotation' ? RotateCcw : TriangleAlert}
                detail={detail}
              >
                {title}.
              </Stamp>
            </span>
          ))}
        </>
      }
      onSelect={onSelect}
    />
  );
}
