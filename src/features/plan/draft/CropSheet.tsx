import { Check, Info, RotateCcw, TriangleAlert } from 'lucide-react';
import { type ReactNode, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { ScreenSheet } from '@/app/shell';
import { besideNumberWords, varietyNameOf } from '@/domain/grow-list/words';
import { resultsUntil } from '@/domain/results';
import { cropNoun, titleOf } from '@/domain/schedule';
import type { Draft, PassedOver, Placement, Unplaced } from '@/domain/suggest';
import { causeWords } from '@/services/ending/causes';
import { BedChoices } from '@/ui/BedChoices';
import { Button } from '@/ui/Button';
import { SwitchRow } from '@/ui/Fields';
import { ResultNote } from '@/ui/ResultNote';
import { Stamp } from '@/ui/Stamp';
import { YearChart } from '@/ui/YearChart';
import { HowMuch } from '../HowMuch';
import type { Drafted } from './data';
import { pathToWish } from './paths';
import type { Tweaks } from './tweaks';
import { aboutWords, barsOf, couldBeLarger, notesOf, reasonsOf, wayOf, whyWords } from './words';

type Crop = Placement | Unplaced;

const isPlaced = (crop: Crop): crop is Placement => 'place' in crop;

const find = ({ beds, unplaced }: Draft, itemId: string | null): Crop | undefined =>
  [...beds.flatMap(({ placements }) => placements), ...unplaced].find(
    ({ item }) => item.id === itemId,
  );

/** A crop of the draft: why it is where it is, or why it is nowhere, and what can be changed. */
export function CropSheet({
  drafted,
  tweaks,
  itemId,
  onClose,
}: {
  drafted: Drafted;
  tweaks: Tweaks;
  itemId: string | null;
  onClose: () => void;
}) {
  const crop = find(drafted.draft, itemId);
  // While the sheet slides away it still says what it said.
  const [shown, setShown] = useState(crop);
  const [isMoving, setMoving] = useState(false);
  if (crop && crop !== shown) {
    setShown(crop);
    if (crop.item.id !== shown?.item.id) setMoving(false);
  }
  // What had the focus is gone when the sheet turns to the beds, and back.
  const page = useRef<HTMLDivElement>(null);
  const wasMoving = useRef(isMoving);
  useLayoutEffect(() => {
    if (wasMoving.current !== isMoving) page.current?.focus();
    wasMoving.current = isMoving;
  }, [isMoving]);
  const close = () => {
    setMoving(false);
    onClose();
  };
  const title = shown
    ? isMoving
      ? `Where will the ${cropNoun(shown.crop)} go?`
      : titleOf(shown.crop, varietyNameOf(shown.item, shown.variety))
    : '';
  return (
    <ScreenSheet open={crop !== undefined} onClose={close} title={title}>
      <div ref={page} tabIndex={-1} className="outline-none">
        {shown &&
          (isMoving ? (
            <Moves drafted={drafted} tweaks={tweaks} crop={shown} onDone={() => setMoving(false)} />
          ) : (
            <About
              drafted={drafted}
              tweaks={tweaks}
              crop={shown}
              onMove={() => setMoving(true)}
              onClose={close}
            />
          ))}
      </div>
    </ScreenSheet>
  );
}

function About({
  drafted: { names, input, passedOver },
  tweaks,
  crop: wish,
  onMove,
  onClose,
}: {
  drafted: Drafted;
  tweaks: Tweaks;
  crop: Crop;
  onMove: () => void;
  onClose: () => void;
}) {
  const navigate = useNavigate();
  const { item, crop } = wish;
  const { household } = input.records.plot;
  const result = useMemo(
    () => resultsUntil(input.season, input.records).get(crop.id),
    [input, crop.id],
  );
  return (
    <div className="flex flex-col gap-4">
      {isPlaced(wish) ? (
        <>
          <p>{aboutWords(wish)}</p>
          <YearChart bars={barsOf(wish)} today={input.today} />
          <Why placement={wish} passed={passedOver(item.id)} names={names} />
        </>
      ) : (
        <p>{whyWords(wish, names)}</p>
      )}
      {result && (
        <ResultNote
          result={result}
          names={{ problem: names.problem, cause: causeWords }}
          wanted={wish.variety}
        />
      )}
      <div className="flex gap-3">
        <Button className="flex-1" onClick={onMove}>
          {isPlaced(wish) ? 'Move it' : 'Choose a bed'}
        </Button>
        <Button
          variant="secondary"
          className="flex-1"
          onClick={() => {
            onClose();
            void tweaks.leaveOut(wish);
          }}
        >
          Leave it out
        </Button>
      </div>
      <div className="flex flex-col gap-1">
        <HowMuch
          crop={crop}
          item={item}
          household={household}
          onChange={(asked) => void tweaks.resize(wish, asked)}
        />
        <p className="text-small empty:hidden">{besideNumberWords(crop, item, household)}</p>
        {isPlaced(wish) && couldBeLarger(wish) && (
          <Button
            variant="quiet"
            className="-ml-4 self-start"
            onClick={() => void tweaks.resize(wish, {})}
          >
            Make room for all of them
          </Button>
        )}
      </div>
      <div>
        {isPlaced(wish) && (
          <SwitchRow
            label={`Keep it in ${wish.bed.name}`}
            detail="Another draft leaves it there."
            checked={wish.place.kept === true}
            onChange={(isLocked) => void tweaks.lock(wish, isLocked)}
          />
        )}
        <SwitchRow
          label="Must have"
          detail="It gets a place before the others."
          checked={item.mustHave === true}
          onChange={(mustHave) => void tweaks.setMustHave(wish, mustHave)}
        />
      </div>
      <Button
        variant="quiet"
        className="-ml-4 self-start"
        onClick={() => navigate(pathToWish(crop.id, item.id))}
      >
        Change when and how it is grown
      </Button>
    </div>
  );
}

/** Everything that speaks for its place and against it, a sentence each. */
function Why({
  placement,
  passed,
  names,
}: {
  placement: Placement;
  passed: PassedOver | null;
  names: Drafted['names'];
}) {
  const { goodWords, warnings } = reasonsOf(placement, names);
  const line = (key: string, icon: ReactNode, words: string) => (
    <li key={key} className="flex gap-2">
      {icon}
      <span>{words}</span>
    </li>
  );
  const look = 'mt-1 size-4 shrink-0';
  return (
    <ul aria-label="Why here" className="flex flex-col gap-2 text-small">
      {warnings.map(({ id, level, title, detail }) => (
        <li key={title}>
          <Stamp
            tone={level === 'avoid' ? 'today' : 'soon'}
            icon={id === 'rotation' ? RotateCcw : TriangleAlert}
            detail={detail}
          >
            {title}.
          </Stamp>
        </li>
      ))}
      {goodWords.map((words) => line(words, <Check aria-hidden className={look} />, words))}
      {notesOf({ ...placement, passed }, names).map((words) =>
        line(words, <Info aria-hidden className={look} />, words),
      )}
    </ul>
  );
}

/** Every other bed that it could go in, with what would have to make way for it. */
function Moves({
  drafted: { movesFor, input, names },
  tweaks,
  crop: wish,
  onDone,
}: {
  drafted: Drafted;
  tweaks: Tweaks;
  crop: Crop;
  onDone: () => void;
}) {
  const { id } = wish.item;
  const ways = useMemo(() => {
    const { items, records } = input;
    const cropOf = (itemId: string) => {
      const item = items.find((one) => one.id === itemId);
      return item && records.crop(item.cropId);
    };
    return movesFor(id).map((move) => wayOf(move, names, { cropOf, beds: records.beds }));
  }, [movesFor, id, input, names]);
  return (
    <div className="flex flex-col gap-4">
      {ways.length > 0 ? (
        <BedChoices
          choices={ways}
          onPick={({ move }) => {
            onDone();
            void tweaks.move(wish, move);
          }}
        />
      ) : (
        <p>There is no other bed that it could go in.</p>
      )}
      <Button variant="secondary" onClick={onDone}>
        Back
      </Button>
    </div>
  );
}
