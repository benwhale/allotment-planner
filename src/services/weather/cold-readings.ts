/** What the owner reads from a max-min thermometer on the plot, and what the app learns from it. */
import {
  type AllotmentDb,
  db,
  type Repo,
  repo,
  type TransactionResult,
  usePlot,
  useRows,
} from '@/db';
import {
  areaLow,
  type ComparedReading,
  compareReadings,
  type LearnedCold,
  learnCold,
  type PlotFrost,
} from '@/domain/frost';
import type { ColdReading, FrostSettings, WeatherDay } from '@/domain/types';
import { once } from '../once';
import { useWeather } from './hooks';

const NO_READINGS: readonly ColdReading[] = [];

const taught = once(
  (
    rows: readonly ColdReading[],
    plotId: string | undefined,
    days: readonly WeatherDay[],
  ): { compared: ComparedReading[]; learned: LearnedCold | null } => {
    const compared = compareReadings(
      rows.filter((row) => row.plotId === plotId),
      days,
    );
    return { compared, learned: learnCold(compared) };
  },
);

/** Every reading beside the weather of its nights, and what they teach. Undefined while loading. */
export function useColdReadings() {
  const plot = usePlot();
  const rows = useRows('coldReadings');
  const { days } = useWeather();
  if (plot === undefined || !rows) return undefined;
  // Without readings the weather makes no difference, so the answer stays the same object.
  return rows.length > 0 ? taught(rows, plot?.id, days) : taught(NO_READINGS, undefined, NO_DAYS);
}
const NO_DAYS: readonly WeatherDay[] = [];

/** The same object for as long as the figure is the same, because much is worked out from it. */
const withLearned = once(
  (settings: FrostSettings | undefined, learned: string): PlotFrost => ({
    ...(settings ?? { microclimate: 'average' }),
    ...(learned !== 'null' && { learned: JSON.parse(learned) as LearnedCold }),
  }),
);

/**
 * What a night's low on the plot depends on. Whatever speaks of one asks this and not `plot.frost`,
 * so that no two screens disagree. Undefined while loading.
 */
export function usePlotFrost(): PlotFrost | undefined {
  const settings = usePlot()?.frost;
  const known = useColdReadings();
  return known && withLearned(settings, JSON.stringify(known.learned));
}

/**
 * Writes down a reading, in place of any of the same day. What the weather service had for its
 * nights is kept with it, unless they are not all known yet.
 */
export function saveColdReading(
  plotId: string,
  reading: Pick<ColdReading, 'date' | 'since' | 'minC'>,
  days: readonly WeatherDay[],
  on: { db: AllotmentDb; repo: Repo } = { db, repo },
): Promise<TransactionResult<void>> {
  const areaMinC = areaLow(days, reading);
  return on.repo.transaction('Thermometer', async (tx) => {
    for (const row of await on.db.coldReadings.where({ plotId }).toArray()) {
      if (row.deletedAt === null && row.date === reading.date) {
        await tx.remove('coldReadings', row.id);
      }
    }
    const { date, since, minC } = reading;
    await tx.add('coldReadings', {
      ...{ plotId, date, since, minC },
      ...(areaMinC !== null && { areaMinC }),
    });
  });
}
