/** Crops and varieties of the user's own, made from what the back of a seed packet says. */
import { addDays, yearOf } from '@/domain/dates';
import { isPerennial, perennialSeasons, resolveMethod } from '@/domain/schedule';
import {
  type Crop,
  type CropMethod,
  type FrostDates,
  firstStageOf,
  type ISODate,
  type RotationGroup,
  type Variety,
} from '@/domain/types';
import { datesOf, monthsIn, monthsOf, spellsOf } from './months';
import { capital } from './words';

/** What a packet says. Months go from 1 to 12. */
export interface Packet {
  name: string;
  indoors: number[];
  outdoors: number[];
  /** Planting out what was sown indoors, or planting what was bought. */
  planting: number[];
  picking: number[];
  inRowCm: number;
  betweenRowCm: number;
  group: RotationGroup;
  notes: string;
}

const later = (a: ISODate, b: ISODate) => (a > b ? a : b);

/** What a crop would say on its packet, to start from. */
export function packetOf(crop: Crop, frost: FrostDates): Packet {
  const months = { indoors: [], outdoors: [], planting: [], picking: [] } as Record<
    'indoors' | 'outdoors' | 'planting' | 'picking',
    number[]
  >;
  const year = yearOf(frost.lastSafe);
  for (const method of crop.methods) {
    const plan = resolveMethod({ crop, method }, frost, year);
    const { sowIndoors, sowDirect, plantOut, firstHarvest, lastHarvest, clear } = plan;
    if (sowIndoors) months.indoors.push(...monthsIn(sowIndoors));
    if (sowDirect) months.outdoors.push(...monthsIn(sowDirect));
    if (plantOut && sowIndoors) {
      // The plan gives the last of them another week. Taking it off keeps the months as typed.
      const to = addDays(plantOut.to, -7);
      months.planting.push(...monthsIn({ from: plantOut.from, to: later(plantOut.from, to) }));
    } else if (plantOut && !sowDirect) months.planting.push(...monthsIn(plantOut));
    const season = firstHarvest
      ? { from: firstHarvest.from, to: (lastHarvest ?? firstHarvest).to }
      : clear;
    if (season && !isPerennial(crop)) months.picking.push(...monthsIn(season));
  }
  if (isPerennial(crop)) {
    months.picking.push(...perennialSeasons(crop, undefined).flatMap(monthsOf));
  }
  const once = (list: number[]) => [...new Set(list)].sort((a, b) => a - b);
  return {
    name: crop.name,
    indoors: once(months.indoors),
    outdoors: once(months.outdoors),
    planting: once(months.planting),
    picking: once(months.picking),
    inRowCm: crop.spacing.inRowCm,
    betweenRowCm: crop.spacing.betweenRowCm,
    group: crop.rotationGroup,
    notes: crop.notes,
  };
}

/** Spells of months that a crop can be sown in, or planted in, as separate ways of growing it. */
const WAYS = {
  indoors: { ids: ['indoor-sow', 'autumn-indoor-sow'], label: 'Sow indoors, plant out' },
  outdoors: { ids: ['direct-sow', 'autumn-direct-sow'], label: 'Sow outdoors' },
  planting: { ids: ['plants', 'autumn-plants'], label: 'Plant out' },
} as const;
type Start = keyof typeof WAYS;
const MOST_SPELLS = 2;

type Spell = readonly [first: number, last: number];
const monthsUntil = (from: number, to: number) => (to - from + 12) % 12;
const middleOf = ([first, last]: Spell) => first + monthsUntil(first, last) / 2;
/** The spell that opens soonest from a month on. */
const spellFrom = (month: number, spells: readonly Spell[]): Spell | undefined =>
  [...spells].sort((a, b) => monthsUntil(month, a[0]) - monthsUntil(month, b[0]))[0];

const WEEKS_IN_MONTH = 4.35;
/** Nothing is worth planting out sooner after sowing than this. */
const LEAST_WEEKS = 2;

/** What cannot be saved as it is, by field. */
export function faultsOf(packet: Packet): Partial<Record<keyof Packet, string>> {
  const { name, indoors, outdoors, planting } = packet;
  const faults: ReturnType<typeof faultsOf> = {};
  if (!name.trim()) faults.name = 'Give it a name.';
  if ([indoors, outdoors, planting].every((months) => months.length === 0)) {
    faults.outdoors = 'Tap the months in which it is sown or planted.';
  }
  for (const key of ['indoors', 'outdoors', 'planting', 'picking'] as const) {
    if (spellsOf(packet[key]).length > MOST_SPELLS) {
      faults[key] = 'This can hold two spells in a year. Join some of them up.';
    }
  }
  return faults;
}

/** A crop of the user's own. What the packet leaves out is taken from the crop that it is like. */
export function cropFrom(packet: Packet, like: Crop, id: string): Crop {
  const { indoors, planting, picking, inRowCm, betweenRowCm, group, notes } = packet;
  const seasons = spellsOf(picking);
  const starts: Start[] = indoors.length > 0 ? ['indoors', 'outdoors'] : ['outdoors', 'planting'];
  const methods = starts.flatMap((start) =>
    spellsOf(packet[start])
      .slice(0, MOST_SPELLS)
      .map((spell, i): CropMethod => {
        const usual = like.methods.find((m) => firstStageOf[m.id] === STAGE[start]);
        const { depthCm, germinationDays, minSoilTempC, hardenOffDays, holdDaysMax, pace } =
          usual ?? {};
        const out = spellFrom(spell[0], spellsOf(planting));
        const weeks =
          out && Math.round(((middleOf(out) - middleOf(spell) + 12) % 12) * WEEKS_IN_MONTH);
        const season = isPerennial(like) ? undefined : spellFrom(spell[0], seasons);
        return defined({
          // Tubers, sets and crowns are planted as those of the crop that it is like.
          id: start === 'planting' && usual && i === 0 ? usual.id : WAYS[start].ids[i as 0 | 1],
          label: WAYS[start].label,
          anchor: 'fixed',
          sowDates: datesOf(spell),
          frostShift: 'none',
          depthCm,
          germinationDays,
          minSoilTempC,
          hardenOffDays,
          holdDaysMax,
          pace,
          weeksToTransplant:
            start === 'indoors'
              ? Math.max(LEAST_WEEKS, weeks ?? usual?.weeksToTransplant ?? 5)
              : undefined,
          harvestDates: season && datesOf(season),
        });
      }),
  );
  const isKin = group === like.rotationGroup;
  const { binomial: _binomial, thermal: _thermal, perennial, ...rest } = like;
  return defined({
    ...rest,
    id,
    name: capital(packet.name.trim()),
    aliases: [],
    rotationGroup: group,
    family: isKin ? like.family : 'other',
    methods,
    spacing: { inRowCm, betweenRowCm },
    perennial:
      perennial && seasons.length > 0
        ? { ...perennial, harvestWindows: seasons.map(datesOf) }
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

/** Leaves out what is not known, because the database keeps a missing field and an empty one apart. */
const defined = <T extends object>(record: { [K in keyof T]: T[K] | undefined }): T =>
  Object.fromEntries(Object.entries(record).filter(([, value]) => value !== undefined)) as T;

/** An id for a name that nothing has yet: 'oca', or 'oca-2'. */
export function idFor(name: string, isTaken: (id: string) => boolean): string {
  const plain = name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const slug = plain.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'own';
  for (let n = 1; ; n++) {
    const id = n === 1 ? slug : `${slug}-${n}`;
    if (!isTaken(id)) return id;
  }
}

// ── Varieties ────────────────────────────────────────────────────────────────

export interface VarietyPacket {
  name: string;
  /** When it is picked, for a crop whose season decides that. */
  picking: number[];
  /** Weeks until it is picked, for one that goes by its age. Null = as for the crop. */
  weeks: number | null;
  notes: string;
}

/** Whether the time of year brings the crop on, rather than its age: fruit, leeks and garlic. */
export const goesBySeason = (crop: Crop): boolean =>
  isPerennial(crop) || crop.methods.some((m) => m.harvestDates !== undefined);

export function varietyFrom(packet: VarietyPacket, crop: Crop, id: string): Variety {
  const [season] = goesBySeason(crop) ? spellsOf(packet.picking) : [];
  const days = packet.weeks !== null && !goesBySeason(crop) ? packet.weeks * 7 : null;
  return defined({
    id,
    name: packet.name.trim(),
    harvestDates: season && datesOf(season),
    daysToMaturity: days === null ? undefined : [Math.max(7, days - 7), days + 7],
    notes: packet.notes.trim() || undefined,
  });
}

/** The same back again, to change a variety of the user's own. */
export function varietyPacketOf(variety: Variety | undefined): VarietyPacket {
  const { harvestDates, daysToMaturity } = variety ?? {};
  return {
    name: variety?.name ?? '',
    picking: harvestDates ? monthsOf(harvestDates) : [],
    weeks: daysToMaturity ? Math.round((daysToMaturity[0] + daysToMaturity[1]) / 14) : null,
    notes: variety?.notes ?? '',
  };
}
