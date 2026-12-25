import { ChevronLeft, ChevronRight } from 'lucide-react';
import { memo, useEffect, useEffectEvent, useMemo, useState } from 'react';
import { useMatch, useSearchParams } from 'react-router';
import { Mode, ModeButton, useToday, useToolSwitch } from '@/app/shell';
import { useLayout, useRows } from '@/db';
import { addDays, onYear, yearOf } from '@/domain/dates';
import type { ISODate } from '@/domain/types';
import { useMapStore } from '@/map';
import { StepBetween } from '@/ui/StepBetween';
import { useHeldPress } from '@/ui/use-held-press';
import { nearestWeek } from '@/ui/year';
import { useDrawnDate, useGrown } from '../data';
import { emptyOn, type Span, spanOf } from './beds';
import { DATE_TOOL, showDay, useFrostBands } from './data';
import { frostWords } from './frost';
import { daySentence, dayTitle, shortDayTitle } from './words';

/**
 * The plot on another day. The title bar says which, and what there is to see. The buttons go
 * through the year a week at a time, or to the same week of another year, and back to today. It goes
 * by the day alone, so it is not drawn once more for the scene that the map makes of that.
 */
export const DateMode = memo(
  function DateMode() {
    const today = useToday();
    const date = useDrawnDate();
    const { years, sentence, shortSentence } = useDay(date, today);
    const { leave } = useToolSwitch(DATE_TOOL);
    useEscape(leave);

    const [first, last] = years;
    const year = yearOf(date);
    const isSeen = (day: ISODate) => yearOf(day) >= first && yearOf(day) <= last;
    /**
     * Nothing when that is in a year that there is nothing to see of. It goes from the day that is
     * asked for, so that a quick press counts before the last one is drawn.
     */
    const by = (step: (from: ISODate) => ISODate) =>
      isSeen(step(date))
        ? () => {
            const day = step(useMapStore.getState().date ?? today);
            if (isSeen(day)) showDay(day, today);
          }
        : undefined;
    const byYears = (n: number) => (from: ISODate) =>
      nearestWeek(onYear(from.slice(5), yearOf(from) + n), today);
    const [back, on] = [by((from) => addDays(from, -7)), by((from) => addDays(from, 7))];
    const title = dayTitle(date, today);
    return (
      <>
        <Mode
          title={title}
          detail={sentence}
          shortTitle={shortDayTitle(date, today)}
          shortDetail={shortSentence}
        >
          {/* As close together as fits a small phone, also with large letters. */}
          <div className="@container/mode -mx-4 flex-1 beside:contents">
            <div className="flex gap-[8px] px-[12px] @max-[18.5rem]/mode:gap-[6px] @max-[16rem]/mode:px-[8px] beside:contents">
              <ModeButton
                small
                icon={ChevronLeft}
                label="Week back"
                disabled={!back}
                {...useHeldPress(back)}
              />
              <ModeButton
                small
                icon={ChevronRight}
                label="Week on"
                disabled={!on}
                {...useHeldPress(on)}
              />
              <StepBetween
                label="Year"
                less={{ label: 'Year before', onPress: by(byYears(-1)) }}
                more={{ label: 'Year after', onPress: by(byYears(1)) }}
              >
                <span className="@max-[18.5rem]/mode:text-small">{year}</span>
              </StepBetween>
              <ModeButton
                variant="primary"
                label="Today"
                aria-label="Back to today"
                onClick={leave}
                className="below:px-0 @max-[18.5rem]/mode:text-small beside:mt-auto"
              />
            </div>
          </div>
        </Mode>
        <p aria-live="polite" className="sr-only">
          {useSettled([title, sentence].filter(Boolean).join('. '))}
        </p>
      </>
    );
  },
  () => true,
);

/** What there is to say of a day, once the records are there. */
function useDay(
  date: ISODate,
  today: ISODate,
): { years: Span['years']; sentence?: string; shortSentence?: string } {
  const layout = useLayout();
  const grown = useGrown();
  const amendments = useRows('amendments');
  const span = useMemo(
    () => spanOf(grown ?? [], amendments ?? [], today),
    [grown, amendments, today],
  );
  const frost = useFrostBands(yearOf(date));
  const { years, since } = span;
  if (!layout || !grown || !amendments) return { years };
  const facts = {
    date,
    today,
    beds: layout.beds.length,
    empty: emptyOn(layout, grown, date),
    isBeforeRecords: since === null || date < since,
    frost: frostWords(date, frost),
  };
  // The strip has the frost as well.
  return {
    years,
    sentence: daySentence(facts),
    shortSentence: daySentence({ ...facts, frost: null }),
  };
}

/** Escape leaves the mode, but closes a sheet that is open over the plot first, which does so itself. */
function useEscape(leave: () => void): void {
  const [params] = useSearchParams();
  const isAlone = useMatch('/plot') !== null && !params.has('sheet');
  const onEscape = useEffectEvent(() => isAlone && leave());
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !e.defaultPrevented && onEscape();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}

const SETTLED_MS = 500;

/** Words for a screen reader, once they have stopped changing. */
function useSettled(words: string): string {
  const [settled, setSettled] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setSettled(words), SETTLED_MS);
    return () => clearTimeout(timer);
  }, [words]);
  return settled;
}
