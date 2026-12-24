/** What the back of a seed packet says, and what that means for growing the crop. */
import { addDays, addWeeks, yearOf } from '@/domain/dates';
import {
  firstStage,
  isPerennial,
  isTransplanted,
  perennialSeasons,
  resolveMethod,
} from '@/domain/schedule';
import type { Crop, CropMethod, FrostDates, RotationGroup } from '@/domain/types';
import { datesOf, inMonths, monthsIn, monthsOf, spellsOf, spellWords } from './months';

/** What a packet says. Months go from 1 to 12. */
export interface Packet {
  name: string;
  indoors: number[];
  outdoors: number[];
  /** Planting out what was sown first, or planting what was bought. */
  planting: number[];
  picking: number[];
  inRowCm: number;
  betweenRowCm: number;
  group: RotationGroup;
  notes: string;
}

/** The fields that each start a way of growing. */
export type Start = 'indoors' | 'outdoors' | 'planting';
/** Months that follow one another. The last can be in the next year. */
export type Spell = readonly [first: number, last: number];

/** Whether what is sown outdoors stands in a seedbed first, as leeks do. */
export const isSeedbed = (crop: Pick<Crop, 'methods'>): boolean =>
  crop.methods.some((method) => firstStage(method) === 'sowDirect' && isTransplanted(method));

/**
 * Whether it is raised from seed and then planted out. If so, that is what its planting months are
 * about. If not, they are about plants, sets or tubers that were bought.
 */
export const isRaised = ({ indoors, outdoors }: Packet, like: Pick<Crop, 'methods'>): boolean =>
  indoors.length > 0 || (outdoors.length > 0 && isSeedbed(like));

/**
 * What a crop would say on its packet, to start from. For one of the user's own it is what they
 * typed: what they left out stays empty, and goes on being worked out from the age of the plants.
 */
export function packetOf(crop: Crop, frost: FrostDates, isOwn = false): Packet {
  const year = yearOf(frost.lastSafe);
  const planOf = (method: CropMethod) => resolveMethod({ crop, method }, frost, year);
  const startOf = (method: CropMethod) =>
    method.sowDates ? monthsOf(method.sowDates) : monthsIn(planOf(method)[firstStage(method)]);
  const outOf = (method: CropMethod) => {
    const { plantOut } = planOf(method);
    if (!plantOut || (isOwn && !method.plantOutWeeks)) return [];
    // The plan gives the last of them another week, unless the crop says when they go out.
    if (!method.plantOutWeeks) return monthsIn({ ...plantOut, to: addDays(plantOut.to, -7) });
    if (method.anchor !== 'fixed') return monthsIn(plantOut);
    // As it was typed, even if the plan has to wait for the last frost.
    const [from, to] = method.plantOutWeeks;
    return monthsIn({ from: addWeeks(frost.lastSafe, from), to: addWeeks(frost.lastSafe, to) });
  };
  const pickingOf = (method: CropMethod) => {
    if (method.harvestDates) return monthsOf(method.harvestDates);
    if (isOwn) return [];
    const { firstHarvest, lastHarvest, clear } = planOf(method);
    return monthsIn(
      firstHarvest ? { from: firstHarvest.from, to: (lastHarvest ?? firstHarvest).to } : clear,
    );
  };

  const at = (stage: ReturnType<typeof firstStage>) =>
    crop.methods.filter((method) => firstStage(method) === stage);
  const [indoors, outdoors, bought] = [at('sowIndoors'), at('sowDirect'), at('plantOut')];
  const raised = [...indoors, ...outdoors].filter(isTransplanted);
  // A packet is of seed or of plants, so what is told is one of them.
  const told = raised.length > 0 ? [...indoors, ...outdoors] : [...outdoors, ...bought];
  const months = (of: readonly CropMethod[], read: (method: CropMethod) => number[]) =>
    [...new Set(of.flatMap(read))].sort((a, b) => a - b);
  return {
    name: crop.name,
    indoors: months(indoors, startOf),
    outdoors: months(outdoors, startOf),
    planting: raised.length > 0 ? months(raised, outOf) : months(bought, startOf),
    picking: isPerennial(crop) ? seasonsOf(crop, isOwn) : months(told, pickingOf),
    inRowCm: crop.spacing.inRowCm,
    betweenRowCm: crop.spacing.betweenRowCm,
    group: crop.rotationGroup,
    notes: crop.notes,
  };
}

/** The months in which a perennial is picked. What was typed is in whole months. */
function seasonsOf(crop: Crop, isOwn: boolean): number[] {
  const seasons = perennialSeasons(crop, undefined);
  const isTyped = seasons.every(
    (dates) => spellsOf(monthsOf(dates)).map(datesOf).join() === dates.join(),
  );
  if (isOwn && !isTyped) return [];
  return [...new Set(seasons.flatMap(monthsOf))].sort((a, b) => a - b);
}

/** One way of growing that a packet tells: a spell of sowing or planting, and what follows it. */
export interface PacketWay {
  start: Start;
  spell: Spell;
  /** Raised first and then moved to its bed. */
  isMoved: boolean;
  /** When it is moved, if the packet says so. */
  out?: Spell | undefined;
  /** When it is picked, if the packet says so. A perennial is picked in all of its seasons. */
  season?: Spell | undefined;
}

export function waysIn(packet: Packet, like: Crop): PacketWay[] {
  const raised = isRaised(packet, like);
  const starts: Start[] = raised ? ['indoors', 'outdoors'] : ['outdoors', 'planting'];
  const outs = raised ? spellsOf(packet.planting) : [];
  const seasons = isPerennial(like) ? [] : spellsOf(packet.picking);
  const outAfter = (sown: number): Spell | undefined => {
    const out = spellAfter(sown, outs);
    // One spell of planting out can serve an early sowing and a later one.
    return out && isIn(sown, out) ? [sown, out[1]] : out;
  };
  return starts.flatMap((start) => {
    const isMoved = start === 'indoors' || (start === 'outdoors' && isSeedbed(like));
    return spellsOf(packet[start]).map((spell) => ({
      start,
      spell,
      isMoved,
      out: isMoved ? outAfter(spell[0]) : undefined,
      season: spellAfter(spell[0], seasons),
    }));
  });
}

const monthsUntil = (from: number, to: number) => (to - from + 12) % 12;
/** How many months after a month a spell ends, if it is open then or opens later. */
const endAfter = (month: number, [first, last]: Spell) =>
  isIn(month, [first, last])
    ? monthsUntil(month, last)
    : monthsUntil(month, first) + monthsUntil(first, last);
const isIn = (month: number, [first, last]: Spell) =>
  monthsUntil(first, month) <= monthsUntil(first, last);

/** The spell that is open in a month, or else the one that opens next. */
const spellAfter = (month: number, spells: readonly Spell[]): Spell | undefined =>
  spells.find((spell) => isIn(month, spell)) ??
  [...spells].sort((a, b) => monthsUntil(month, a[0]) - monthsUntil(month, b[0]))[0];

/** So many spells of one kind fit in a year. */
const MOST_SPELLS = 2;
/** Nothing waits longer than this to be planted out, so months further off are those before it. */
const LONGEST_WAIT_MONTHS = 9;

/** What cannot be saved as it is, by field. */
export function faultsOf(packet: Packet, like: Crop): Partial<Record<keyof Packet, string>> {
  const { name, indoors, outdoors, planting, picking } = packet;
  const faults: ReturnType<typeof faultsOf> = {};
  if (!name.trim()) faults.name = 'Give it a name.';
  if ([indoors, outdoors, planting].every((months) => months.length === 0)) {
    faults.outdoors = 'Tap the months in which it is sown or planted.';
  }

  const ways = waysIn(packet, like);
  if (isRaised(packet, like)) {
    const tooShort = ways.find(
      ({ spell, out }) => out && endAfter(spell[0], out) < endAfter(spell[0], spell),
    );
    if (tooShort) {
      faults.planting = `It is sown ${inMonths(tooShort.spell)}, so planting out has to last as long.`;
    }
    // Months that no sowing leads to would be lost, whether that is a whole spell or its start.
    for (const months of spellsOf(planting)) {
      const those = ways.filter(({ out }) => out?.[1] === months[1]);
      const isReached = those.some(
        ({ spell, out }) =>
          out?.[0] === months[0] && monthsUntil(spell[0], months[0]) <= LONGEST_WAIT_MONTHS,
      );
      if (those.length === 0) {
        faults.planting ??= `Nothing is sown for planting out ${inMonths(months)}.`;
      } else if (!isReached) {
        faults.planting = 'It cannot be planted out before it is sown.';
      }
    }
  }
  const lost = isPerennial(like)
    ? undefined
    : spellsOf(picking).find(([first]) => ways.every(({ season }) => season?.[0] !== first));
  if (lost && ways.length > 0) {
    faults.picking = `Nothing is sown or planted for ${spellWords(lost)}. Join the months up, or say when that is started.`;
  }
  for (const key of ['indoors', 'outdoors', 'planting', 'picking'] as const) {
    if (spellsOf(packet[key]).length > MOST_SPELLS) {
      faults[key] = 'This can hold two spells in a year. Join some of them up.';
    }
  }
  return faults;
}
