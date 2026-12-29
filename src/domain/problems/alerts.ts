/** What to look out for on the plot now, and what to do about it. Frost has its own warning. */
import { addDays, yearOf } from '../dates';
import { COVER_WARNING, meshPutOn, type Placed, type PlotOutlook } from '../tasks';
import type { Alert, ISODate, Problem, RainReading, TaskState } from '../types';
import { buildTimeline } from '../water';
import { type CoverAdvice, type CoverSeason, coverAdvice, coverSeasons, needsCover } from './pests';
import {
  BLIGHT_SHOWS_DAYS,
  blightRisk,
  drySpellRisk,
  GUSTS_KMH,
  heatRisk,
  isLooselyCovered,
  windRisk,
} from './weather';
import { blightText, coverText, drySpellText, heatText, windText } from './words';

/** What has been decided about jobs, by their key: `latestDecisions`. */
export type Decisions = ReadonlyMap<string, TaskState>;

/**
 * The `TaskState` that says a warning was dealt with. There is one for each planting, so that a crop
 * that goes in later is warned about as well.
 */
export const decisionKeys = ({ key, affects }: Alert): string[] =>
  affects.map(({ plantingId }) => decisionKey(key, plantingId));

const decisionKey = (key: string, plantingId: string) => `${key}:${plantingId}`;

/** For how many days somebody who dealt with a warning hears no more of it. */
const QUIET_DAYS: Partial<Record<Alert['kind'], number>> = {
  blight: 7,
  wind: 14,
  heat: 7,
  'dry-spell': 14,
};
/** A gale comes seldom enough to be told of each one. */
const QUIET_AFTER_GALE_DAYS = 3;

/** The day until which a warning is put off. The weather does not wait for a week. */
export const putOffUntil = ({ kind }: Alert, today: ISODate): ISODate =>
  addDays(today, kind === 'pest-window' ? 7 : 1);

/** The weather is there for days, and a pest for months. */
const isPest = ({ kind }: Alert) => Number(kind === 'pest-window');

const MOST_SEVERE_FIRST = (a: Alert, b: Alert) =>
  b.severity - a.severity ||
  isPest(a) - isPest(b) ||
  a.from.localeCompare(b.from) ||
  a.key.localeCompare(b.key);

export interface AlertOutlook extends Pick<PlotOutlook, 'weather' | 'today' | 'hour'> {
  /** The user's own rain gauge, which knows better than the weather service. */
  rainReadings?: RainReading[] | undefined;
  timeZone?: string | undefined;
}

/** Only for what is growing, and only what nobody has dealt with. The most severe comes first. */
export function alerts(
  plantings: readonly Placed[],
  problems: readonly Problem[],
  outlook: AlertOutlook,
  decisions: Decisions = new Map(),
): Alert[] {
  const { weather, today } = outlook;
  const all = [
    ...coverAlerts(plantings, problems, today, decisions),
    ...(weather ? weatherAlerts(plantings, problems, weather, outlook) : []),
  ];
  return all
    .map((alert) => ({
      ...alert,
      affects: alert.affects.filter(
        ({ plantingId }) =>
          !isQuiet(alert, decisions.get(decisionKey(alert.key, plantingId)), today),
      ),
    }))
    .filter((alert) => alert.affects.length > 0)
    .sort(MOST_SEVERE_FIRST);
}

function isQuiet({ kind, severity }: Alert, decision: TaskState | undefined, today: ISODate) {
  if (!decision) return false;
  const { state, until, doneAt } = decision;
  if (state === 'dismissed') return true;
  if (state === 'snoozed') return until !== undefined && today < until;
  const days = kind === 'wind' && severity === 3 ? QUIET_AFTER_GALE_DAYS : QUIET_DAYS[kind];
  return days === undefined || !doneAt || today < addDays(doneAt, days);
}

const affected = (plants: readonly Placed[]): Alert['affects'] =>
  plants.map(({ planting }) => ({ plantingId: planting.id }));

// ── Pests ────────────────────────────────────────────────────────────────────

const pestIds = ({ pests }: CoverSeason) => [...new Set(pests.map(({ problem }) => problem.id))];
/** What a season of cover is known by: when it starts, and against what. */
const seasonKey = (season: CoverSeason) => [season.from, ...pestIds(season)].join(':');
const coverKey = (season: CoverSeason) => `${COVER_WARNING}${seasonKey(season)}`;

/** Whether "Not this year" was said of a cover against the same pests, in this season or another. */
const isTurnedDown = (
  { placed, season }: CoverAdvice,
  problems: readonly Problem[],
  today: ISODate,
  decisions: Decisions,
) =>
  coverSeasons(placed.ctx.crop, problems, yearOf(today)).some(
    (other) =>
      decisions.get(decisionKey(coverKey(other), placed.planting.id))?.state === 'dismissed' &&
      pestIds(season).every((id) => pestIds(other).includes(id)),
  );

/** Whether the job of the mesh was ticked off for this season: during it, or before it began. */
function isMeshTicked(
  { placed, season }: CoverAdvice,
  problems: readonly Problem[],
  decisions: Decisions,
): boolean {
  const on = meshPutOn(decisions, placed.planting.id);
  if (on === null) return false;
  // Counted from the day of the tick, because a crop that stands over winter meets the pest again.
  const next = [yearOf(on), yearOf(on) + 1]
    .flatMap((year) => coverSeasons(placed.ctx.crop, problems, year))
    .filter(({ to }) => to >= on)
    .sort((a, b) => a.from.localeCompare(b.from))
    .at(0);
  return next !== undefined && seasonKey(next) === seasonKey(season);
}

function coverAlerts(
  plantings: readonly Placed[],
  problems: readonly Problem[],
  today: ISODate,
  decisions: Decisions,
): Alert[] {
  const groups = new Map<string, CoverAdvice[]>();
  for (const placed of plantings) {
    const advice = coverAdvice(placed, problems, today);
    if (!advice) continue;
    const { what, season } = advice;
    if (what === 'cover') {
      if (placed.cover !== 'open' || isTurnedDown(advice, problems, today, decisions)) continue;
      if (isMeshTicked(advice, problems, decisions)) continue;
    } else if (isMeshed(placed)) {
      // One mesh is over the whole bed, and another crop in it may still need it.
      if (bedMates(placed, plantings).some((mate) => needsCover(mate, problems, today))) continue;
    } else {
      const answer = decisions.get(decisionKey(coverKey(season), placed.planting.id));
      const isOn = answer?.state === 'done' || isMeshTicked(advice, problems, decisions);
      if (!isOn) continue;
    }
    const key = `${what}:${seasonKey(season)}`;
    groups.set(key, [...(groups.get(key) ?? []), advice]);
  }
  return [...groups.values()].flatMap((group): Alert[] => {
    const [first] = group;
    if (!first) return [];
    const { what, season } = first;
    const isCover = what === 'cover';
    // A pest whose time is over by now is no reason to cover.
    const ahead = season.pests.filter(({ window: { to } }) => !isCover || to >= today);
    const pests = [...new Set(ahead.map(({ problem }) => problem))];
    const [pest] = pests;
    const starts = group.map(({ atRisk }) => atRisk.from).sort();
    const until =
      group
        .map(({ atRisk }) => atRisk.to)
        .sort()
        .at(-1) ?? season.to;
    return [
      {
        key: isCover ? coverKey(season) : `alert:uncover:${seasonKey(season)}`,
        kind: 'pest-window',
        severity: isCover ? 2 : 1,
        ...coverText(what, pests, until, until < season.to),
        ...(pest && pests.length === 1 && { problemId: pest.id }),
        affects: affected(group.map(({ placed }) => placed)),
        from: isCover ? (starts[0] ?? season.from) : season.to,
        to: isCover ? until : addDays(season.to, 14),
        reasons: ahead.map(({ problem, window }) => ({
          kind: 'pest-season',
          problemId: problem.id,
          window,
        })),
      },
    ];
  });
}

/** Fleece may be there against the cold, so it is not for this to say when it comes off. */
const isMeshed = ({ cover }: Placed) => cover === 'mesh';

/** The beds under mesh that a warning says can be uncovered. */
export const meshedBeds = ({ key, affects }: Alert, plantings: readonly Placed[]): string[] => {
  if (!key.startsWith('alert:uncover:')) return [];
  const ids = new Set(affects.map(({ plantingId }) => plantingId));
  return [
    ...new Set(
      plantings.flatMap((placed) =>
        ids.has(placed.planting.id) && isMeshed(placed) ? (placed.planting.bedId ?? []) : [],
      ),
    ),
  ];
};

const bedMates = ({ planting }: Placed, plantings: readonly Placed[]) =>
  plantings.filter(
    (other) => other.planting.id !== planting.id && other.planting.bedId === planting.bedId,
  );

// ── Weather ──────────────────────────────────────────────────────────────────

function weatherAlerts(
  plantings: readonly Placed[],
  problems: readonly Problem[],
  weather: NonNullable<PlotOutlook['weather']>,
  { today, hour, rainReadings, timeZone }: AlertOutlook,
): Alert[] {
  const year = yearOf(today);
  const found: Alert[] = [];

  const lateBlight = problems.find(({ trigger }) => trigger === 'hutton');
  const blight = lateBlight && blightRisk(plantings, lateBlight, weather, today);
  if (blight) {
    found.push({
      key: `alert:blight:${year}`,
      kind: 'blight',
      severity: 3,
      ...blightText(blight, today),
      problemId: lateBlight.id,
      affects: affected(blight.plants),
      from: blight.window.from,
      to: addDays(blight.window.to, BLIGHT_SHOWS_DAYS),
      reasons: blight.reasons,
    });
  }

  const wind = windRisk(plantings, problems, weather, today);
  if (wind) {
    const isSevere = wind.kmh >= GUSTS_KMH.severe;
    found.push({
      key: `alert:${isSevere ? 'gale' : 'wind'}:${year}`,
      kind: 'wind',
      severity: isSevere ? 3 : 2,
      ...windText(wind, isSevere, today, {
        covered: wind.plants.some(isLooselyCovered),
        tall: wind.plants.some((placed) => !isLooselyCovered(placed)),
      }),
      affects: affected(wind.plants),
      ...wind.window,
      reasons: wind.reasons,
    });
  }

  const heat = heatRisk(plantings, weather, today);
  for (const where of ['inside', 'outside'] as const) {
    const risk = heat?.[where];
    if (!risk) continue;
    found.push({
      key: `alert:heat-${where}:${year}`,
      kind: 'heat',
      severity: 2,
      ...heatText(risk, where, today),
      affects: affected(risk.plants),
      ...risk.window,
      reasons: risk.reasons,
    });
  }

  const timeline = buildTimeline({ weather: [...weather], rainReadings, today, hour, timeZone });
  const dry = timeline && drySpellRisk(plantings, problems, weather, timeline, hour);
  if (dry) {
    const [problemId] = dry.problemIds;
    found.push({
      key: `alert:dry-spell:${year}`,
      kind: 'dry-spell',
      severity: 1,
      ...drySpellText(dry.problemIds),
      ...(problemId && dry.problemIds.length === 1 && { problemId }),
      affects: affected(dry.plants),
      ...dry.window,
      reasons: dry.reasons,
    });
  }
  return found;
}
