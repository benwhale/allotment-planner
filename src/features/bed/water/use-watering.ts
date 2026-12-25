import { useEffect, useRef } from 'react';
import { repo } from '@/db';
import type { Bed, ISODate, Plot, WateringEvent } from '@/domain/types';
import { usualSoak, type WateringChoice } from '@/domain/water';
import { changeSource, changeWatering, logWatering, readBedWater } from '@/services/water';

/**
 * Saves what is said about one watering, tap by tap and in that order: a soak takes longer to work
 * out than a number of cans. Without an `event` the first amount writes one down.
 */
export function useWatering({
  bed,
  defaults,
  event,
  onLogged,
}: {
  bed: Bed;
  defaults: Plot['defaults'];
  event: WateringEvent | undefined;
  onLogged: (event: WateringEvent) => void;
}) {
  const latest = useRef(event);
  // It hears of an event that it logged itself before the screen does.
  useEffect(() => {
    latest.current = event;
  }, [event]);

  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const inTurn = async (save: () => Promise<WateringEvent | undefined>) => {
    const saving = queue.current.then(save);
    queue.current = saving.catch(() => undefined);
    latest.current = await saving;
  };

  return {
    pour: (choice: WateringChoice, date: ISODate, sourceButtId: string | undefined) =>
      inTurn(async () => {
        const known = latest.current;
        if (known) {
          const { result } = await changeWatering([{ event: known, bed }], choice, defaults);
          return result[0];
        }
        const size = (await readBedWater(bed.id, { on: date })) ?? usualSoak(bed, defaults);
        const options = { date, defaults, sourceButtId };
        const [logged] = (await logWatering([size], choice, options)).result;
        if (logged) onLogged(logged);
        return logged;
      }),
    move: (date: ISODate) =>
      inTurn(async () => {
        const known = latest.current;
        if (!known) return undefined;
        return (await repo.update('wateringEvents', known.id, { date }, 'Watering')).result;
      }),
    from: (sourceButtId: string | undefined) =>
      inTurn(async () => {
        const known = latest.current;
        return known && (await changeSource([known], sourceButtId)).result[0];
      }),
  };
}
