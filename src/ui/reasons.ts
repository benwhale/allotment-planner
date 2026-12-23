/** Turns structured reasons into sentences, so that every screen explains things the same way. */
import type { Cover, ISODate, MilestoneKey, Reason } from '../domain/types';
import { formatDate, plural } from './format';

/** Names for the ids that a reason holds. Return undefined for one that is not known. */
export interface ReasonNames {
  tree?: (id: string) => string | undefined;
  area?: (id: string) => string | undefined;
  crop?: (id: string) => string | undefined;
  planting?: (id: string) => string | undefined;
  problem?: (id: string) => string | undefined;
  milestone?: (key: MilestoneKey) => string | undefined;
}

export const coverWords: Record<Cover, string> = {
  open: 'no cover',
  fleece: 'fleece',
  mesh: 'mesh',
  cloche: 'a cloche',
  coldframe: 'a cold frame',
  polytunnel: 'a polytunnel',
  greenhouse: 'a greenhouse',
};

const mm = (n: number) => `${n < 10 ? Math.round(n * 10) / 10 : Math.round(n)} mm`;
const words = (key: string) => key.replaceAll('-', ' ');

const amendmentWords: Record<Extract<Reason, { kind: 'amendment' }>['amendment'], string> = {
  manure: 'manured',
  compost: 'composted',
  leafmould: 'given leaf mould',
  lime: 'limed',
  fertiliser: 'fed',
  mulch: 'mulched',
  'mulch-removed': 'mulch taken off',
  'green-manure-sown': 'green manure sown',
  'green-manure-dug-in': 'green manure dug in',
  dug: 'dug over',
  forked: 'forked over',
  weeded: 'weeded',
  covered: 'covered',
  uncovered: 'uncovered',
  'ph-test': 'pH tested',
};

/** One reason as a phrase with no capital or full stop: "4 mm of rain in 8 days". */
export function reasonPhrase(reason: Reason, today: ISODate, names: ReasonNames = {}): string {
  const on = (date: ISODate) => formatDate(date, today);
  switch (reason.kind) {
    case 'rain':
      return reason.mm < 0.1
        ? `no rain in ${plural(reason.days, 'day')}`
        : `${mm(reason.mm)} of rain in ${plural(reason.days, 'day')}`;
    case 'et':
      return `about ${mm(reason.mm)} lost to sun and wind in ${plural(reason.days, 'day')}`;
    case 'watered':
      return `watered with ${plural(Math.round(reason.litres), 'litre')} on ${on(reason.date)}`;
    case 'forecast-rain':
      return `about ${mm(reason.mm)} of rain expected ${on(reason.date)} (${Math.round(reason.probPct)}% likely)`;
    case 'tree':
      return `${names.tree?.(reason.treeId) ?? 'tree'} roots add about ${Math.round(reason.sharePct)}% to what it needs`;
    case 'hedge':
      return `${names.area?.(reason.areaId) ?? 'hedge'} roots add about ${Math.round(reason.sharePct)}% to what it needs`;
    case 'cover':
      return reason.cover === 'open' ? 'open to the rain' : `under ${coverWords[reason.cover]}`;
    case 'mulch':
      return 'mulch is slowing the drying';
    case 'soil-check':
      return `you found it ${reason.state} on ${on(reason.date)}`;
    case 'critical-stage':
      return `${names.crop?.(reason.cropId) ?? 'this crop'} needs steady water at ${words(reason.stage)}`;
    case 'model-reset':
      return 'the estimate started again after a gap in the weather records, so check the soil';
    case 'rotation':
      return `${words(reason.group)} last grew here in ${reason.lastYear}; leave about ${plural(reason.minGapYears, 'year')}`;
    case 'soil-disease':
      return `${names.problem?.(reason.problemId) ?? words(reason.problemId)} can stay in this soil until about ${reason.untilYear}`;
    case 'amendment':
      return `${amendmentWords[reason.amendment]} on ${on(reason.date)}`;
    case 'season':
      return reason.note;
    case 'soil-temp':
      return `soil is about ${Math.round(reason.c)} °C and needs ${Math.round(reason.needC)} °C`;
    case 'frost-risk':
      return `about ${Math.round(reason.tMinC)} °C forecast for ${on(reason.date)}`;
    case 'observation':
      return `you saw ${names.milestone?.(reason.milestone) ?? words(reason.milestone)} on ${on(reason.date)}`;
    case 'height':
      return `${Math.round(reason.cm)} cm tall on ${on(reason.date)}, against about ${Math.round(reason.expectedCm)} cm expected`;
    case 'thermal-time':
      return `about ${Math.round(reason.pct)}% of the warmth it needs to crop so far`;
    case 'drift': {
      const who = names.planting?.(reason.plantingId) ?? 'this planting';
      const days = Math.round(Math.abs(reason.days));
      if (days === 0) return `${who} is on time`;
      return `${who} is running about ${plural(days, 'day')} ${reason.days > 0 ? 'late' : 'early'}`;
    }
    case 'harvest-rate':
      return `picking is ${reason.trend}, last on ${on(reason.lastDate)}`;
    case 'text':
      return reason.text;
  }
}

/** All the reasons as one sentence: "4 mm of rain in 8 days; under fleece." */
export function explain(
  reasons: readonly Reason[],
  today: ISODate,
  names: ReasonNames = {},
): string {
  const text = reasons.map((r) => reasonPhrase(r, today, names)).join('; ');
  if (!text) return '';
  const sentence = text.charAt(0).toUpperCase() + text.slice(1);
  return /[.!?]$/.test(sentence) ? sentence : `${sentence}.`;
}
