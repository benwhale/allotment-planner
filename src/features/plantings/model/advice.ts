/** What to know before planting something in a bed. It advises and never stops anyone. */
import { type ConditionAdvice, conditionRules, fullLedger } from '@/domain/condition';
import { addDays, daysBetween } from '@/domain/dates';
import { describeReasons } from '@/domain/reasons';
import { bedHistory, type RotationCheck, rotationCheck, soilDiseases } from '@/domain/rotation';
import {
  type CropChoice,
  cropNoun,
  cropsBeforeFrost,
  firstStage,
  harvestWords,
  isPerennial,
  seasonOf,
  startWindow,
} from '@/domain/schedule';
import type { Amendment, Bed, Crop, Planting, ProblemLog } from '@/domain/types';
import { plural } from '@/ui/format';
import { nextWindow } from './choices';
import type { Place, Proposal } from './propose';
import { aboutWords, dayWords, nounsOf } from './words';

export interface Advice {
  id: string;
  level: ConditionAdvice['level'];
  title: string;
  detail: string;
}

/** What is on record about the plot. */
export interface Records {
  plantings: readonly Planting[];
  amendments: readonly Amendment[];
  problemLogs: readonly ProblemLog[];
  crops: (cropId: string) => Crop | undefined;
}

export const historyOf = (bedId: string, records: Records, through: number) => ({
  history: bedHistory(bedId, records, through),
  diseases: soilDiseases(bedId, records),
});

const levels: readonly Advice['level'][] = ['avoid', 'caution', 'tip'];

/** Everything worth saying about a proposal, most serious first. */
export function adviceFor(
  proposal: Proposal,
  bed: Pick<Bed, 'id' | 'shape'>,
  place: Place,
  records: Records,
): Advice[] {
  const { crop, sowings } = proposal;
  const from = sowings.map((s) => s.from).sort()[0] ?? place.today;
  const ledger = fullLedger(records.amendments, records.plantings, records.crops);
  // What was there when a crop went in is no help once it is growing.
  const condition = proposal.wish.started ? [] : conditionRules(bed, ledger, crop, from);
  const advice = [
    ...roomAdvice(proposal, place),
    ...rotationAdvice(checkRotation(proposal, bed.id, records)),
    ...condition.map(({ rule, level, title, reasons }) => ({
      id: rule,
      level,
      title,
      detail: describeReasons(reasons),
    })),
    ...timingAdvice(proposal, place),
  ];
  return advice.sort((a, b) => levels.indexOf(a.level) - levels.indexOf(b.level));
}

/** Whether the crop may follow what grew in the bed before. */
export function checkRotation(
  { crop, variety, sowings }: Pick<Proposal, 'crop' | 'variety' | 'sowings'>,
  bedId: string,
  records: Records,
): RotationCheck {
  const [first] = sowings;
  const year = first?.seasonYear ?? 0;
  const { history, diseases } = historyOf(bedId, records, year);
  const candidate = {
    crop,
    year,
    from: first?.from ?? null,
    to: first?.until ?? null,
    ...(variety && { variety }),
    ...(first?.region && { region: first.region }),
  };
  return rotationCheck(candidate, history, diseases);
}

function rotationAdvice({ level, reasons, season }: RotationCheck): Advice[] {
  if (level === 'ok') return [];
  const hasDisease = reasons.some((r) => r.kind === 'soil-disease');
  const title =
    level === 'avoid'
      ? hasDisease
        ? 'Not in this bed, because of disease'
        : 'Too soon for this bed'
      : 'A little soon for this bed';
  return [{ id: 'rotation', level, title, detail: describeReasons(reasons, { year: season }) }];
}

function roomAdvice(
  { crop, shares, follows, holdDays, wish }: Proposal,
  { today }: Place,
): Advice[] {
  const advice: Advice[] = [];
  const noun = cropNoun(crop);
  if (shares.length > 0) {
    const ends = shares.map((n) => n.until);
    const last = ends.includes(null) ? undefined : ends.sort().at(-1);
    const until = last ? ` until about ${aboutWords(last, today)}` : '';
    const isDrawn = 'region' in wish.amount;
    advice.push({
      id: 'room',
      level: 'caution',
      title: 'They would share the ground',
      detail: `${isDrawn ? 'This ground has' : 'The bed has'} ${nounsOf(shares)} in it${until}.`,
    });
  }
  if (follows?.isHurried) {
    advice.push({
      id: 'hurry',
      level: 'caution',
      title: `Clear the ground by ${dayWords(follows.by, today)}`,
      detail: `That is sooner than planned for ${nounsOf(follows.neighbours)}, but the ${noun} need it then.`,
    });
  }
  if (holdDays >= 7) {
    const care =
      firstStage(wish.method) === 'sowIndoors'
        ? 'Move them to bigger pots if they fill the ones they are in.'
        : 'Thin them in the seedbed if they crowd each other.';
    advice.push({
      id: 'hold',
      level: 'tip',
      title: `They wait about ${plural(Math.round(holdDays / 7), 'week')}`,
      detail: `They are ready before the ground is free. ${care}`,
    });
  }
  return advice;
}

/** Days outside the season for starting a crop that nobody would notice. */
const NEAR_DAYS = 10;

function timingAdvice(
  { crop, variety, wish, sowings }: Proposal,
  { frost, today }: Place,
): Advice[] {
  const { plan } = sowings[0] ?? {};
  const start = plan?.[firstStage(wish.method)];
  if (!plan || !start || wish.started) return [];
  const choice: CropChoice = { crop, variety, method: wish.method };
  if (!isPerennial(crop) && !cropsBeforeFrost(choice, plan, frost)) {
    const { doing } = harvestWords(crop);
    return [
      {
        id: 'frost',
        level: 'caution',
        title: 'Frost may come first',
        detail: `The first frost is likely before there is any ${doing} to do.`,
      },
    ];
  }
  if (!wish.from) return [];
  const best = nextWindow(choice, frost, addDays(wish.from, -NEAR_DAYS));
  if (daysBetween(wish.from, best.from) <= NEAR_DAYS) return [];
  // Whichever season is nearer: the one to come, or the one that is over.
  const nearest = startWindow(choice, frost, seasonOf(choice, frost, wish.from));
  return [
    {
      id: 'season',
      level: 'caution',
      title: wish.from < nearest.from ? 'That is early to start' : 'That is late to start',
      detail: `The next good time here is from ${aboutWords(best.from, today)}.`,
    },
  ];
}
