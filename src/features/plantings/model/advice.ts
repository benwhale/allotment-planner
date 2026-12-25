/** What to know before planting something in a bed. It advises and never stops anyone. */
import { type ConditionAdvice, conditionRules, fullLedger } from '@/domain/condition';
import { warningsAt } from '@/domain/grow-list/beds';
import type { Surroundings } from '@/domain/influences';
import { describeReasons } from '@/domain/reasons';
import { bedHistory, type RotationCheck, rotationCheck, soilDiseases } from '@/domain/rotation';
import {
  type CropChoice,
  cropNoun,
  cropsBeforeFrost,
  firstStage,
  harvestWords,
  isPerennial,
  offSeason,
  offSeasonWords,
} from '@/domain/schedule';
import type { Amendment, Bed, Crop, Planting, ProblemLog } from '@/domain/types';
import { plural } from '@/ui/format';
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
  /** What stands around the beds, and in them. */
  around: Surroundings;
}

export const historyOf = (bedId: string, records: Records, through: number) => ({
  history: bedHistory(bedId, records, through),
  diseases: soilDiseases(bedId, records),
});

const levels: readonly Advice['level'][] = ['avoid', 'caution', 'tip'];

/** Everything worth saying about a proposal, most serious first. */
export function adviceFor(
  proposal: Proposal,
  bed: Pick<Bed, 'id' | 'shape' | 'use'>,
  place: Place,
  records: Records,
): Advice[] {
  const { crop, sowings } = proposal;
  const { today } = place;
  const from = sowings.map((s) => s.from).sort()[0] ?? today;
  const ledger = fullLedger({ ...records, beds: [bed] });
  // Whether a crop should go in is no help once it is growing, nor is what was there before it.
  const isGrowing = proposal.wish.started !== undefined;
  const condition = isGrowing ? [] : conditionRules(bed, ledger, crop, from);
  const advice = [
    ...(isGrowing ? [] : warningsAt(bed, records.around, { crop, from, today })),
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
  const method = wish.isMethodChosen ? wish.method : undefined;
  const off = offSeason({ crop, variety, method }, start, frost);
  // Only a time that somebody asked for can be out of season. A way of growing that is not for the
  // variety is worth a word at any time.
  if (!off || !(wish.start || off.why === 'unsuited')) return [];
  return [{ id: 'season', level: 'caution', ...offSeasonWords(off, crop, today) }];
}
