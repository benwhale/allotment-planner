/** Crops and varieties of the user's own, made from what the back of a seed packet says. */
import { addWeeks, daysBetween, monthsIn, onYear, yearOf } from '@/domain/dates';
import { capital, formatAbout, inMonths, type Spell, spellsOf } from '@/domain/reasons';
import {
  firstStage,
  isPerennial,
  plantingAgeDays,
  resolveMethod,
  startWindow,
} from '@/domain/schedule';
import type { Crop, CropMethod, FrostDates, ISODate, Variety } from '@/domain/types';
import { datesOf, monthsOf, yearlyWindow } from './months';
import { faultsOf, type Packet, type PacketWay, type Start, waysIn } from './packet';

/** No crop that is grown afresh takes longer than this from its first day to its first picking. */
const LONGEST_SEASON_DAYS = 400;
const A_WEEK_DAYS = 7;

type Notes = Partial<Record<keyof Packet, string>>;

/** What cannot be saved as it is, by field, and what the form says below a field that can. */
export function checkPacket(
  packet: Packet,
  like: Crop,
  frost: FrostDates,
): { faults: Notes; hints: Notes } {
  const faults = faultsOf(packet, like);
  const hints: Notes = {};
  const crop = cropFrom(packet, like, 'own', frost);
  const year = yearOf(frost.lastSafe);
  const isYearly = !isPerennial(crop);
  if (packet.picking.length === 0 && crop.methods.length > 0) {
    hints.picking = isYearly
      ? 'Left empty, it is worked out from the day it was started.'
      : 'Left empty, it is picked when the crop that it grows like is.';
  }
  for (const method of crop.methods) {
    const plan = resolveMethod({ crop, method }, frost, year);
    const start = plan[firstStage(method)];
    const { plantOut, firstHarvest } = plan;
    const typed = plantOutTyped(method, frost, year);
    if (typed && plantOut && daysBetween(typed, plantOut.from) > A_WEEK_DAYS) {
      hints.planting = `Frost can harm it, so your plan has it out from ${formatAbout(plantOut.from)}.`;
    } else if (!typed && method.weeksToTransplant) {
      hints.planting = `Left empty, it is planted out at about ${method.weeksToTransplant} weeks old.`;
    }
    const wait = isYearly && start && firstHarvest && daysBetween(start.from, firstHarvest.from);
    if (wait && wait > LONGEST_SEASON_DAYS) {
      faults.picking ??= 'It cannot be ready that early in the year. Start with a later month.';
    }
  }
  return { faults, hints };
}

/** The first day on which the packet has it planted. */
function plantOutTyped(method: CropMethod, frost: FrostDates, year: number): ISODate | undefined {
  if (method.plantOutWeeks) return addWeeks(frost.lastGrassSafe, method.plantOutWeeks[0]);
  const isPlanted = firstStage(method) === 'plantOut';
  return isPlanted && method.sowDates ? onYear(method.sowDates[0], year) : undefined;
}

/** A crop of the user's own. What the packet leaves out is taken from the crop that it is like. */
export function cropFrom(packet: Packet, like: Crop, id: string, frost: FrostDates): Crop {
  const { picking, inRowCm, betweenRowCm, group, notes } = packet;
  const isKin = group === like.rotationGroup;
  const { binomial: _binomial, thermal: _thermal, perennial, ...rest } = like;
  return defined({
    ...rest,
    id,
    name: capital(packet.name.trim()),
    aliases: [],
    rotationGroup: group,
    family: isKin ? like.family : 'other',
    methods: methodsFrom(waysIn(packet, like), like, frost),
    spacing: { inRowCm, betweenRowCm },
    perennial:
      perennial && picking.length > 0
        ? { ...perennial, harvestWindows: spellsOf(picking).map(datesOf) }
        : perennial,
    goodAfter: isKin ? like.goodAfter : [],
    goodBefore: isKin ? like.goodBefore : [],
    problems: isKin ? like.problems : [],
    varieties: [],
    notes: notes.trim(),
    sources: [],
    quality: 'unreviewed',
  });
}

const STAGE = { indoors: 'sowIndoors', outdoors: 'sowDirect', planting: 'plantOut' } as const;
type MethodId = CropMethod['id'];

function methodsFrom(ways: readonly PacketWay[], like: Crop, frost: FrostDates): CropMethod[] {
  const starts = [...new Set(ways.map(({ start }) => start))];
  return starts.flatMap((start) => {
    const those = ways.filter((way) => way.start === start);
    const kin = like.methods.filter((method) => firstStage(method) === STAGE[start]);
    const ids = idsFor(start, those, kin, { like, frost });
    return those.flatMap((way, i): CropMethod[] => {
      const id = ids[i];
      if (!id) return [];
      const usual = kin.find((method) => method.id === id) ?? kin[0];
      const { depthCm, germinationDays, minSoilTempC, hardenOffDays, holdDaysMax, pace } =
        usual ?? {};
      const method = defined<CropMethod>({
        id,
        label: labelOf(way, those.length > 1),
        anchor: 'fixed',
        sowDates: datesOf(way.spell),
        frostShift: 'none',
        depthCm,
        germinationDays,
        minSoilTempC,
        hardenOffDays,
        holdDaysMax,
        pace,
        harvestDates: way.season && datesOf(way.season),
      });
      return [way.isMoved ? { ...method, ...movingOut(way, usual, frost) } : method];
    });
  });
}

/** 'Sow outdoors', or 'Sow outdoors from March to April' where there is another spell of it. */
function labelOf({ start, spell, isMoved }: PacketWay, isOneOfTwo: boolean): string {
  const when = isOneOfTwo ? ` ${inMonths(spell)}` : '';
  if (start === 'planting') return `Plant${when}`;
  const where = start === 'indoors' ? 'indoors' : isMoved ? 'in a seedbed' : 'outdoors';
  return `Sow ${where}${when}${isMoved ? ', plant out' : ''}`;
}

/** For a spell that the likeness has no way of growing for: one for spring and one for autumn. */
const SPARE: Record<Start | 'dormant', readonly [MethodId, MethodId]> = {
  indoors: ['indoor-sow', 'autumn-indoor-sow'],
  outdoors: ['direct-sow', 'autumn-direct-sow'],
  planting: ['plants', 'autumn-plants'],
  dormant: ['sets', 'autumn-sets'],
};
const middleOf = ([first, last]: Spell) => first + ((last - first + 12) % 12) / 2;
const monthsApart = (a: number, b: number) => {
  const apart = Math.abs(a - b) % 12;
  return Math.min(apart, 12 - apart);
};

/**
 * An id for each spell, no two of them the same. What the likeness starts at about that time of year
 * lends its id. So a crop whose months are changed later keeps the ways that its plantings point at.
 */
function idsFor(
  start: Start,
  ways: readonly PacketWay[],
  kin: readonly CropMethod[],
  { like, frost }: { like: Crop; frost: FrostDates },
): (MethodId | undefined)[] {
  const ids: (MethodId | undefined)[] = ways.map(() => undefined);
  const pairs = kin.flatMap((method) => {
    // As it was typed, for a crop that is changed. Its plan can start later, because of frost.
    const months = method.sowDates
      ? monthsOf(method.sowDates)
      : monthsIn(startWindow({ crop: like, method }, frost, yearOf(frost.lastSafe)));
    const [spell = [1, 12]] = spellsOf(months);
    return ways.map((way, i) => ({
      i,
      id: method.id,
      apart: monthsApart(middleOf(way.spell), middleOf(spell)),
    }));
  });
  for (const { i, id } of pairs.sort((a, b) => a.apart - b.apart)) {
    if (!ids[i] && !ids.includes(id)) ids[i] = id;
  }
  const isDormant = kin.some(({ id }) => id === 'tubers' || id.endsWith('sets'));
  const [spring, autumn] = SPARE[isDormant ? 'dormant' : start];
  for (const [i, { spell }] of ways.entries()) {
    const spare = middleOf(spell) % 12 < 6.5 ? [spring, autumn] : [autumn, spring];
    ids[i] ??= spare.find((id) => !ids.includes(id));
  }
  return ids;
}

/** Nothing is worth planting out sooner after sowing than this. */
const LEAST_WEEKS = 2;
const USUAL_WEEKS = 5;

/** The packet's months for planting out. They are kept in weeks from the frost, as for every crop. */
function movingOut(
  { spell, out }: PacketWay,
  usual: CropMethod | undefined,
  frost: FrostDates,
): Pick<CropMethod, 'weeksToTransplant' | 'plantOutWeeks'> {
  if (!out) {
    return { weeksToTransplant: usual ? Math.round(plantingAgeDays(usual) / 7) : USUAL_WEEKS };
  }
  const year = yearOf(frost.lastSafe);
  const sown = yearlyWindow(datesOf(spell), year);
  const sameYear = yearlyWindow(datesOf(out), year);
  const moved = sameYear.from >= sown.from ? sameYear : yearlyWindow(datesOf(out), year + 1);
  // As old as usual, unless the packet leaves no time for that.
  const usualAge = usual && plantingAgeDays(usual);
  const age =
    usualAge && usualAge <= daysBetween(sown.from, moved.to)
      ? usualAge
      : (daysBetween(sown.from, moved.from) + daysBetween(sown.to, moved.to)) / 2;
  const weeks = (date: ISODate) =>
    Math.round((daysBetween(frost.lastGrassSafe, date) / 7) * 100) / 100;
  return {
    weeksToTransplant: Math.max(LEAST_WEEKS, Math.round(age / 7)),
    plantOutWeeks: [weeks(moved.from), weeks(moved.to)],
  };
}

/** Leaves out what is not known, because the database keeps a missing field and an empty one apart. */
const defined = <T extends object>(record: { [K in keyof T]: T[K] | undefined }): T =>
  Object.fromEntries(Object.entries(record).filter(([, value]) => value !== undefined)) as T;

/** An id for a name that nothing has yet: 'oca', or 'oca-2'. '/crops/new' is the form's address. */
export function idFor(name: string, isTaken: (id: string) => boolean): string {
  const plain = name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const slug = plain.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'own';
  for (let n = 1; ; n++) {
    const id = n === 1 ? slug : `${slug}-${n}`;
    if (id !== 'new' && !isTaken(id)) return id;
  }
}

// ── Varieties ────────────────────────────────────────────────────────────────

export interface VarietyPacket {
  name: string;
  /** The ways of growing the crop that suit it. */
  ways: CropMethod['id'][];
  /** When it is picked, for a crop whose season decides that. */
  picking: number[];
  /** Weeks until it is picked, for one that goes by its age. Null = as for the crop. */
  weeks: number | null;
  notes: string;
}

/** Whether the time of year brings the crop on, rather than its age: fruit, leeks and garlic. */
export const goesBySeason = (crop: Crop): boolean =>
  isPerennial(crop) || crop.methods.some((m) => m.harvestDates !== undefined);

/** What cannot be saved as it is, by field. */
export function varietyFaultsOf(
  { name, ways, picking }: VarietyPacket,
  crop: Crop,
): Partial<Record<keyof VarietyPacket, string>> {
  return defined<Partial<Record<keyof VarietyPacket, string>>>({
    name: name.trim() ? undefined : 'Give it a name.',
    ways: ways.length > 0 ? undefined : 'Tick at least one.',
    picking:
      goesBySeason(crop) && spellsOf(picking).length > 1
        ? 'This can hold one season. Join the months up.'
        : undefined,
  });
}

export function varietyFrom(packet: VarietyPacket, crop: Crop, id: string): Variety {
  const [season] = goesBySeason(crop) ? spellsOf(packet.picking) : [];
  const days = packet.weeks !== null && !goesBySeason(crop) ? packet.weeks * 7 : null;
  const suited = crop.methods.filter((way) => packet.ways.includes(way.id));
  return defined({
    id,
    name: packet.name.trim(),
    methods:
      suited.length < crop.methods.length ? suited.map((way) => ({ id: way.id })) : undefined,
    harvestDates: season && datesOf(season),
    daysToMaturity: days === null ? undefined : [Math.max(7, days - 7), days + 7],
    notes: packet.notes.trim() || undefined,
  });
}

/** The same back again, to change a variety of the user's own. */
export function varietyPacketOf(variety: Variety | undefined, crop: Crop): VarietyPacket {
  const { harvestDates, daysToMaturity } = variety ?? {};
  return {
    name: variety?.name ?? '',
    ways: (variety?.methods ?? crop.methods).map((way) => way.id),
    picking: harvestDates ? monthsOf(harvestDates) : [],
    weeks: daysToMaturity ? Math.round((daysToMaturity[0] + daysToMaturity[1]) / 14) : null,
    notes: variety?.notes ?? '',
  };
}
