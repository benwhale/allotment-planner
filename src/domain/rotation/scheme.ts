/** Optional rotation templates, and which part of the rotation each bed is in. */
import { areaM2, centroid } from '../geometry';
import type { Bed, Plot, Reason, RotationGroup } from '../types';
import { daysBefore, diseaseReason, type RotationLevel, rotationRules, worstLevel } from './check';
import {
  type BedHistory,
  type BedYear,
  bedHistory,
  type HistoryCrop,
  isSmallPatch,
  type RotationContext,
  type SoilDisease,
  soilDiseases,
} from './history';

export type RotationScheme = NonNullable<Plot['rotationScheme']>;

export interface RotationTemplate {
  years: 3 | 4;
  name: string;
  description: string;
  /** The order one bed goes through, year after year. */
  courses: { name: string; groups: RotationGroup[] }[];
}

/**
 * The two RHS plans (https://www.rhs.org.uk/vegetables/crop-rotation). Squash, salads and sweetcorn
 * are in neither: they fill space wherever it is convenient.
 */
export const rotationTemplates: Record<3 | 4, RotationTemplate> = {
  3: {
    years: 3,
    name: '3-year rotation',
    description: 'Best when you grow plenty of potatoes and brassicas.',
    courses: [
      { name: 'Potatoes', groups: ['solanaceae'] },
      {
        name: 'Legumes, onions and roots',
        groups: ['legume', 'allium', 'umbellifer', 'chenopod'],
      },
      { name: 'Brassicas', groups: ['brassica'] },
    ],
  },
  4: {
    years: 4,
    name: '4-year rotation',
    description: 'Best when you grow more peas, beans and onions. Leaves a longer gap.',
    courses: [
      { name: 'Legumes', groups: ['legume'] },
      { name: 'Brassicas', groups: ['brassica'] },
      { name: 'Potatoes', groups: ['solanaceae'] },
      { name: 'Onions and roots', groups: ['allium', 'umbellifer', 'chenopod'] },
    ],
  },
};

/** What to store on the plot when the user picks a template. */
export function schemeFrom(years: 3 | 4, startYear: number): RotationScheme {
  return { years, startYear, groups: rotationTemplates[years].courses.map((c) => [...c.groups]) };
}

/** The groups due in a bed. A bed in slot 0 grows `groups[0]` in the start year, then moves on. */
export function courseFor(scheme: RotationScheme, slot: number, year: number): string[] {
  const n = scheme.groups.length;
  const at = (((slot + year - scheme.startYear) % n) + n) % n;
  return scheme.groups[at] ?? [];
}

/** Groups that take turns. The others go anywhere, or stay put. */
export const rotatingGroups = Object.keys(rotationRules) as RotationGroup[];

/**
 * Beds that take part in a rotation in a year: annual ones, unless a perennial crop is still in
 * them that summer.
 */
export function rotatingBeds(beds: readonly Bed[], ctx: RotationContext, year: number): Bed[] {
  const stays = (c: HistoryCrop) =>
    c.group === 'perennial' && !c.failed && (!c.to || c.to > `${year}-06-30`);
  return beds.filter((bed) => {
    if (bed.deletedAt !== null || bed.use !== 'annual') return false;
    const now = bedHistory(bed.id, ctx, year).find((h) => h.year === year);
    return !now?.crops.some(stays);
  });
}

export interface GroupRank {
  group: RotationGroup;
  level: RotationLevel;
  reasons: Reason[];
  /** The latest earlier season with this group. Null = not on record. */
  lastYear: number | null;
  yearsSince: number | null;
}

/** How a whole group would fare in a bed, before a crop is chosen. */
export function checkGroup(
  group: RotationGroup,
  history: BedHistory,
  diseases: readonly SoilDisease[],
  year: number,
): GroupRank {
  const reasons: Reason[] = [];
  let level: RotationLevel = 'ok';
  const rule = rotationRules[group];
  const comesFirst = (h: BedYear) => {
    const own = h.crops.filter((c) => c.group === group);
    const isBefore = (c: HistoryCrop) =>
      h.year < year || (c.greenManure && daysBefore(c, year) !== null);
    return !isSmallPatch(own) && own.some(isBefore);
  };
  const lastYear = history.find((h) => h.year <= year && comesFirst(h))?.year ?? null;
  const yearsSince = rule && lastYear !== null ? year - lastYear : null;
  if (rule && lastYear !== null && yearsSince !== null) {
    if (yearsSince < rule.minGapYears) level = yearsSince === 1 ? rule.nextYear : 'caution';
    reasons.push({ kind: 'rotation', group, lastYear, minGapYears: rule.minGapYears });
  }
  for (const d of diseases) {
    const hosts = d.groups[group];
    if (!hosts || year < d.seenYear || year >= d.persistsUntilYear) continue;
    // When only one of the group is a host, the others may still go in.
    const ruledOut = hosts === 'all' && year < d.avoidUntilYear;
    level = worstLevel([level, ruledOut ? 'avoid' : 'caution']);
    reasons.unshift(diseaseReason(d));
  }
  return { group, level, reasons, lastYear, yearsSince };
}

const COST: Record<RotationLevel, number> = { ok: 0, caution: 4, avoid: 10 };

/** How well a share-out suits the plot. Lower is better. `plan` holds a slot for each of `beds`. */
export function slotScorer(
  allBeds: readonly Bed[],
  scheme: RotationScheme,
  ctx: RotationContext,
  year: number,
): { beds: Bed[]; costOf: (plan: readonly number[]) => number } {
  const slots = scheme.groups.length;
  const beds = rotatingBeds(allBeds, ctx, year);

  const fit = beds.map((bed) => {
    const history = bedHistory(bed.id, ctx, year);
    const diseases = soilDiseases(bed.id, ctx);
    const cropsIn = (y: number) =>
      (history.find((h) => h.year === y)?.crops ?? [])
        .filter((c) => !c.greenManure)
        .map((c) => c.group);
    const last = cropsIn(year - 1);
    const rotating = cropsIn(year).filter((g) => rotatingGroups.includes(g));
    return Array.from({ length: slots }, (_, slot) => {
      let cost = 0;
      for (let ahead = 0; ahead < slots; ahead++) {
        const course = courseFor(scheme, slot, year + ahead) as RotationGroup[];
        const each = course.map((g) => COST[checkGroup(g, history, diseases, year + ahead).level]);
        const mean = each.reduce((a, b) => a + b, 0) / Math.max(1, each.length);
        cost += mean * (ahead === 0 ? 3 : 1);
      }
      const due = courseFor(scheme, slot, year);
      if (rotating.length > 0) cost += rotating.some((g) => due.includes(g)) ? -20 : 10;
      if (last.some((g) => courseFor(scheme, slot, year - 1).includes(g))) cost -= 5;
      return cost;
    });
  });

  const centres = beds.map((bed) => centroid(bed.shape));
  const distance = centres.map((a) => centres.map((b) => Math.hypot(a.x - b.x, a.y - b.y)));
  const spread = Math.max(1, ...distance.flat());
  const areas = beds.map((bed) => areaM2(bed.shape));
  const total = areas.reduce((a, b) => a + b, 0);

  return {
    beds,
    costOf(plan) {
      const share = new Array<number>(slots).fill(0);
      let cost = 0;
      for (const [i, slot] of plan.entries()) {
        cost += fit[i]?.[slot] ?? 0;
        share[slot] = (share[slot] ?? 0) + (areas[i] ?? 0) / total;
        for (let j = 0; j < i; j++) {
          if (plan[j] === slot) cost += ((distance[i]?.[j] ?? 0) / spread) * NEIGHBOURS;
        }
      }
      return cost + share.reduce((sum, s) => sum + Math.abs(s - 1 / slots) * FAIR_SHARE, 0);
    },
  };
}

/** Weights for `slotScorer`, against 4 for a caution and 10 for an "avoid". */
const NEIGHBOURS = 6;
const FAIR_SHARE = 60;

/**
 * Shares the beds out between the parts of a rotation, starting in `year`. It keeps groups off
 * ground they were just on, follows what each bed grew last, respects crops that are already
 * planned, gives each part a fair share of the ground, and keeps the beds of one part close
 * together so that they can share nets. Returns a slot for each bed id (`Bed.rotationSlot`).
 */
export function assignSlots(
  allBeds: readonly Bed[],
  scheme: RotationScheme,
  ctx: RotationContext,
  year: number,
): Record<string, number> {
  const slots = scheme.groups.length;
  const { beds, costOf } = slotScorer(allBeds, scheme, ctx, year);
  if (beds.length === 0 || slots === 0) return {};

  // From a few even starts, move or swap beds for as long as it helps.
  let best: number[] = [];
  let bestCost = Number.POSITIVE_INFINITY;
  for (let start = 0; start < slots; start++) {
    let plan = beds.map((_, i) => (start + Math.floor((i * slots) / beds.length)) % slots);
    let cost = costOf(plan);
    for (let improved = true; improved; ) {
      improved = false;
      const attempt = (next: number[]) => {
        const nextCost = costOf(next);
        if (nextCost >= cost - 1e-9) return;
        [plan, cost, improved] = [next, nextCost, true];
      };
      for (let i = 0; i < beds.length; i++) {
        for (let slot = 0; slot < slots; slot++) attempt(plan.with(i, slot));
        for (let j = 0; j < i; j++) attempt(plan.with(i, plan[j] ?? 0).with(j, plan[i] ?? 0));
      }
    }
    if (cost < bestCost - 1e-9) [best, bestCost] = [plan, cost];
  }
  return Object.fromEntries(beds.map((bed, i) => [bed.id, best[i] ?? 0]));
}

export interface BedOutlook {
  bedId: string;
  year: number;
  /** What the template puts here. Null when no template is used or the bed is not part of it. */
  course: RotationGroup[] | null;
  /** How the template's groups fare against what really grew here. 'ok' without a template. */
  level: RotationLevel;
  /** Why the template's course is not ideal here, worst first. */
  reasons: Reason[];
  /** Every rotating group, best choice first. Works without a template. */
  ranked: GroupRank[];
}

/** After one group, the next in the RHS four-year order: the ground suits it best. */
const followedBy: Partial<Record<RotationGroup, RotationGroup[]>> = {
  legume: ['brassica'],
  brassica: ['solanaceae'],
  solanaceae: ['allium', 'umbellifer', 'chenopod'],
  allium: ['legume'],
  umbellifer: ['legume'],
  chenopod: ['legume'],
  cucurbit: ['brassica', 'allium'],
};

/** What could rotate into a bed in a year, best first. */
export function rankGroups(bedId: string, ctx: RotationContext, year: number): GroupRank[] {
  const history = bedHistory(bedId, ctx, year);
  const diseases = soilDiseases(bedId, ctx);
  const last = history.find((h) => h.year === year - 1)?.groups ?? [];
  const next = last.flatMap((g) => followedBy[g] ?? []);
  return rotatingGroups
    .map((group) => checkGroup(group, history, diseases, year))
    .sort(
      (a, b) =>
        COST[a.level] - COST[b.level] ||
        Number(next.includes(b.group)) - Number(next.includes(a.group)) ||
        (b.yearsSince ?? 99) - (a.yearsSince ?? 99),
    );
}

/** Next year's suggestion for each bed, from the template if there is one, and from its history. */
export function rotationOutlook(
  beds: readonly Bed[],
  scheme: RotationScheme | undefined,
  ctx: RotationContext,
  year: number,
): BedOutlook[] {
  return rotatingBeds(beds, ctx, year).map((bed) => {
    const ranked = rankGroups(bed.id, ctx, year);
    const course =
      scheme && bed.rotationSlot !== undefined
        ? (courseFor(scheme, bed.rotationSlot, year) as RotationGroup[])
        : null;
    const due = ranked.filter((r) => course?.includes(r.group) && r.level !== 'ok');
    const worst = worstLevel(due.map((r) => r.level));
    // One group of several being unwelcome still leaves the others to choose from.
    const eased = course && due.length < course.length && worst === 'avoid' ? 'caution' : worst;
    return {
      bedId: bed.id,
      year,
      course,
      level: eased,
      reasons: due.toSorted((a, b) => COST[b.level] - COST[a.level]).flatMap((r) => r.reasons),
      ranked,
    };
  });
}
