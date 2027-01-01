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
 * nights is kept with it, and with earlier readings whose nights were not all known yet.
 */
export function saveColdReading(
  plotId: string,
  { date, since, minC }: Pick<ColdReading, 'date' | 'since' | 'minC'>,
  days: readonly WeatherDay[],
  on: { db: AllotmentDb; repo: Repo } = { db, repo },
): Promise<TransactionResult<void>> {
  return on.repo.transaction('Thermometer', async (tx) => {
    const rows = (await on.db.coldReadings.where({ plotId }).toArray())
      .filter((row) => row.deletedAt === null)
      .sort((a, b) => a.date.localeCompare(b.date));
    const before = rows.filter((row) => row.date === date);
    const next = rows.find((row) => row.date > date);
    for (const row of rows) {
      if (row.date === date) await tx.remove('coldReadings', row.id);
      // A visit that is written down late: the thermometer was set back then, and not only before.
      else if (row === next && row.since < date) {
        const areaMinC = areaLow(days, { since: date, date: row.date }) ?? undefined;
        await tx.update('coldReadings', row.id, { since: date, areaMinC });
      } else if (row.areaMinC === undefined) {
        const areaMinC = areaLow(days, row);
        if (areaMinC !== null) await tx.update('coldReadings', row.id, { areaMinC });
      }
    }
    // The service may have forgotten nights that it knew when the reading was first written down.
    const kept = before.find((row) => row.since === since && row.areaMinC !== undefined)?.areaMinC;
    const areaMinC = areaLow(days, { since, date }) ?? kept;
    await tx.add('coldReadings', {
      ...{ plotId, date, since, minC },
      ...(areaMinC !== undefined && { areaMinC }),
    });
  });
}
