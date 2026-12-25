import { type ReactNode, useState } from 'react';
import { saved, useSaving, useToday } from '@/app/shell';
import { cropOf, isBegun } from '@/domain/forecast';
import type { Observation } from '@/domain/types';
import { Button } from '@/ui/Button';
import { ownerOf, titleOf, type Watched } from './data';
import { HarvestLog } from './HarvestLog';
import { observe } from './writes';

const ANSWERS: readonly { readiness: NonNullable<Observation['readiness']>; label: string }[] = [
  { readiness: 'ready', label: 'Ready' },
  { readiness: 'nearly', label: 'Nearly' },
  { readiness: 'not-yet', label: 'Not yet' },
];

/** Whether the days of the forecast have come, so that looking tells more than any date. */
export const isToTest = ({ forecast }: Watched, today: string): boolean =>
  Boolean(forecast && forecast.firstHarvest.from <= today && !isBegun(forecast));

/** Asks for a harvest once something is ready. It outlives the question that it came from. */
export function useHarvestLog(): [log: ReactNode, ask: (one: Watched) => void] {
  const [one, setOne] = useState<Watched | null>(null);
  return [one && <HarvestLog one={one} onClose={() => setOne(null)} />, setOne];
}

/** The buttons of the test, without the question. */
export function ReadyButtons({ one, onReady }: { one: Watched; onReady: (one: Watched) => void }) {
  const today = useToday();
  const [isSaving, saveOnce, letAgain] = useSaving();
  return ANSWERS.map(({ readiness, label }) => (
    <Button
      key={readiness}
      variant="secondary"
      disabled={isSaving}
      onClick={() =>
        saveOnce(async () => {
          const said = `${titleOf(one)}: ${label.toLowerCase()}`;
          const isSaved = await saved(said, observe(said, ownerOf(one), { readiness }, today));
          letAgain();
          if (isSaved && readiness === 'ready') onReady(one);
        })
      }
    >
      {label}
    </Button>
  ));
}

/** In place of a date: how to tell that it is ready. */
export function ReadinessTest({ one }: { one: Watched }) {
  const { readyWhen } = cropOf(one).harvest;
  const [log, askForHarvest] = useHarvestLog();
  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset needs a legend, and the words above say it
    <div role="group" aria-label="Is it ready?" className="flex flex-col gap-3">
      <p>
        <strong className="font-semibold">Is it ready?</strong> {readyWhen}
      </p>
      <div className="flex flex-wrap gap-3">
        <ReadyButtons one={one} onReady={askForHarvest} />
      </div>
      {log}
    </div>
  );
}
