/** What to look out for on the plot now, and what to do about it. Frost has its own warning. */
import { addDays, yearOf } from '../dates';
import type { Placed, PlotOutlook } from '../tasks';
import type { Alert, ISODate, Problem, TaskState } from '../types';
import { type CoverAdvice, coverAdvice } from './pests';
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

/** Only for what is growing, and only what nobody has dealt with. The most severe comes first. */
export function alerts(
  plantings: readonly Placed[],
  problems: readonly Problem[],
  { weather, today, hour = 12 }: Pick<PlotOutlook, 'weather' | 'today' | 'hour'>,
  decisions: Decisions = new Map(),
): Alert[] {
  const all = [
    ...coverAlerts(plantings, problems, today, decisions),
    ...(weather ? weatherAlerts(plantings, problems, weather, today, hour) : []),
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

/** What a season of cover is known by: when it starts, and against what. */
const seasonKey = ({ season: { from, pests } }: CoverAdvice) =>
  [from, ...new Set(pests.map(({ problem }) => problem.id))].join(':');
const coverKey = (advice: CoverAdvice) => `alert:cover:${seasonKey(advice)}`;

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
    const isCovered = placed.cover !== 'open';
    const said = decisions.get(decisionKey(coverKey(advice), placed.planting.id));
    if (advice.what === 'cover' && isCovered) continue;
    if (advice.what === 'uncover' && !isMesh(placed) && said?.state !== 'done') continue;
    const key = `${advice.what}:${seasonKey(advice)}`;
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
    return [
      {
        key: isCover ? coverKey(first) : `alert:uncover:${seasonKey(first)}`,
        kind: 'pest-window',
        severity: isCover ? 2 : 1,
        ...coverText(what, pests, season),
        ...(pest && pests.length === 1 && { problemId: pest.id }),
        affects: affected(group.map(({ placed }) => placed)),
        from: isCover ? (starts[0] ?? season.from) : season.to,
        to: isCover ? season.to : addDays(season.to, 14),
        reasons: ahead.map(({ problem, window }) => ({
          kind: 'pest-season',
          problemId: problem.id,
          window,
        })),
      },
    ];
  });
}

const isMesh = ({ cover }: Placed) => cover === 'mesh' || cover === 'fleece';

// ── Weather ──────────────────────────────────────────────────────────────────

function weatherAlerts(
  plantings: readonly Placed[],
  problems: readonly Problem[],
  weather: NonNullable<PlotOutlook['weather']>,
  today: ISODate,
  hour: number,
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

  const dry = drySpellRisk(plantings, problems, weather, today, hour);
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
