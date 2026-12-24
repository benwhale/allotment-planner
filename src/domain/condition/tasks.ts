/** Seasonal jobs that get each bed's soil ready for what is planned in it. */
import { addDays, daysBetween, monthOf, onYear, yearOf } from '../dates';
import { formatAbout, formatMonth } from '../reasons/format';
import { apart } from '../rotation/check';
import { groundSpan, growingSeason } from '../rotation/history';
import type {
  Amendment,
  Bed,
  Crop,
  DateWindow,
  ISODate,
  MonthDay,
  Planting,
  Reason,
  Shape,
  SoilType,
  Task,
} from '../types';
import {
  beforeItFlowers,
  fullLedger,
  greenManureOn,
  groundBeside,
  latest,
  ledgerFor,
  PH_SETTLES_DAYS,
  type SoilContext,
  surfaceOn,
  takesMost,
  turnedInOn,
  upsetsPh,
  wentInOn,
} from './ledger';
import {
  conditionRules,
  digInWindow,
  isPotato,
  isRoot,
  LIME_BEFORE_POTATOES_DAYS,
  LIME_MANURE_GAP_DAYS,
  MANURE_BEFORE_ROOTS_DAYS,
} from './rules';

/** How far ahead a crop has to be planned before its soil jobs appear. */
const LOOK_AHEAD_DAYS = 365;
/** A planned crop with nothing logged is taken as late up to here, and as planted after it. */
const LATE_DAYS = 60;
/** Lime acts slowly, so give it this long before planting if the bed is free. */
const LIME_LEAD_DAYS = 42;
/** Late lime, such as between early potatoes and broccoli, still does some good. */
const LATE_LIME_LEAD_DAYS = 7;
const FEED_LEAD_DAYS = 14;
/** These hold little, so the RHS feeds them from late winter and not in autumn. */
const SANDY: readonly SoilType[] = ['sand', 'sandy-loam'];

/** A planting that is in the bed. */
interface Growing {
  crop: Crop;
  region?: Shape | undefined;
  /** Null = nobody knows. */
  to: ISODate | null;
}
/** A planting still to go in. */
interface Coming {
  planting: Planting;
  crop: Crop;
  from: ISODate;
  to: ISODate | null;
}

const text = (t: string): Reason => ({ kind: 'text', text: t });
const later = (a: ISODate, b: ISODate) => (a > b ? a : b);
const sooner = (a: ISODate, b: ISODate) => (a < b ? a : b);

/** The first window that is real and has not closed yet. */
function openWindow(windows: readonly DateWindow[], today: ISODate): DateWindow | null {
  return windows.find((w) => w.from <= w.to && today <= w.to) ?? null;
}

/**
 * Soil jobs for every bed: test or lime, manure or compost, dig in a green manure, and cover ground
 * that would stand empty over winter. A job is listed before its window opens, and goes away once it
 * is logged. Keys stay the same from day to day. Sorted by when each can start.
 */
export function conditionTasks(ctx: SoilContext<Bed>, today: ISODate): Task[] {
  const { beds, plantings, crops } = ctx;
  const amendments = fullLedger(ctx);
  const tasks = beds
    .filter((bed) => bed.deletedAt === null)
    .flatMap((bed) => {
      const ledger = ledgerFor(bed.id, amendments, today);
      const uses = bedUses(bed.id, plantings, crops, ledger, today);
      const job: Job = { bed, ledger, amendments, today, workable: today, ...uses };
      const dig = digInJob(job);
      if (bed.use === 'perennial') return dig;
      // Nothing else can be done to the soil until the green manure is dug in.
      if (dig[0]) job.workable = later(dig[0].window.from, today);
      const lime = limeJob(job);
      const feed = feedJob(job, lime[0]);
      // Manure or compost spread by the end of January protects the soil as well.
      const winter = winterJob(job).filter((w) => !feed.some((f) => f.window.from <= w.window.to));
      return [...dig, ...lime, ...feed, ...winter];
    })
    .sort((a, b) => a.window.from.localeCompare(b.window.from));

  // One test will do for the whole plot (see `phFor`).
  const firstTest = tasks.find(isTest);
  return tasks.filter((t) => !isTest(t) || t === firstTest);
}

const isTest = ({ action }: Task) =>
  action !== undefined && 'amendment' in action && action.amendment === 'ph-test';

interface Job {
  bed: Bed;
  /** Up to today. */
  ledger: Amendment[];
  amendments: readonly Amendment[];
  today: ISODate;
  /** The first day that the soil can be worked. */
  workable: ISODate;
  growing: Growing[];
  /** Soonest first. */
  coming: Coming[];
}

/** What is in a bed today, and what is still to come. */
function bedUses(
  bedId: string,
  plantings: readonly Planting[],
  crops: SoilContext['crops'],
  ledger: Amendment[],
  today: ISODate,
): { growing: Growing[]; coming: Coming[] } {
  const growing: Growing[] = [];
  const coming: Coming[] = [];
  for (const planting of plantings) {
    const crop = crops(planting.cropId);
    if (!crop || planting.bedId !== bedId || planting.deletedAt !== null || planting.failed) {
      continue;
    }
    const { from, to } = groundSpan(planting, crop);
    const { region } = planting;
    const { clear } = planting.actual;
    if (clear && clear <= today) continue;
    // A green manure is over when the ledger says so, whatever its own dates say.
    const green = ledger.find((a) => a.id === `${planting.id}:green-manure-sown`);
    if (green && turnedInOn(green, ledger)) continue;
    const start = wentInOn(planting);
    const isKnown = to !== null || from === null || crop.lifecycle === 'perennial';
    if (!isKnown && today >= surelyGone(from, planting.seasonYear)) continue;
    if (start) {
      if (start <= today) growing.push({ crop, region, to });
      else coming.push({ planting, crop, from: start, to });
    } else if (from) {
      const late = daysBetween(from, today);
      if (late <= LATE_DAYS) coming.push({ planting, crop, from: later(from, today), to });
      else if (!to || to >= today) growing.push({ crop, region, to });
    } else if (isUndatedGrowing(planting, crop, today)) {
      growing.push({ crop, region, to });
    }
  }
  coming.sort((a, b) => a.from.localeCompare(b.from));
  return { growing, coming };
}

/**
 * Nobody logs everything. A crop with no end date is taken as gone by the summer after its season,
 * because leeks and roots can stand all winter, or by October if it stood the winter before that.
 */
function surelyGone(from: ISODate, seasonYear: number): ISODate {
  const season = growingSeason({ from }, seasonYear);
  return yearOf(from) < season ? `${season}-10-01` : `${season + 1}-06-01`;
}

/** Crops that were there before the app was have no dates. They count until the next spring. */
function isUndatedGrowing({ seasonYear }: Planting, crop: Crop, today: ISODate): boolean {
  const year = yearOf(today);
  if (crop.lifecycle === 'perennial') return seasonYear <= year;
  return seasonYear === year || (seasonYear === year - 1 && monthOf(today) <= 4);
}

const dueHere = ({ crop, from }: Coming): Reason => ({
  kind: 'season',
  note: `${crop.name} goes in here in ${formatAbout(from)}`,
});

function make(
  { bed }: Job,
  key: string,
  title: string,
  window: DateWindow,
  amendment: Amendment['kind'],
  reasons: Reason[],
  forCrop?: Coming,
): Task {
  return {
    key: `condition:${key}`,
    kind: 'condition',
    title,
    window,
    bedId: bed.id,
    ...(forCrop ? { plantingId: forCrop.planting.id } : {}),
    reasons,
    action: { amendment },
  };
}

// ── Green manure ─────────────────────────────────────────────────────────────

/**
 * The first crop that a green manure has to be dug in for. Garlic in part of the bed can stand
 * beside it, until crops take most of the ground between them or the time comes when it has to go
 * anyway. What goes in from then on is better off in ground that has been dug already.
 */
function needsItGone({ bed, growing, coming }: Job, goes: ISODate): Coming | undefined {
  const standing = growing.filter((g) => g.crop.rotationGroup !== 'green-manure');
  const ground = groundBeside(
    standing.map((g) => g.region),
    bed,
  );
  const regionsUpTo = (i: number) => coming.slice(0, i + 1).map((u) => u.planting.region);
  const last = coming.find((u, i) => u.from >= goes || takesMost(regionsUpTo(i), ground));
  return last && coming.find((u) => u.from >= digInWindow(last.from).from);
}

function digInJob(job: Job): Task[] {
  const { bed, ledger, today } = job;
  const green = greenManureOn(ledger, today);
  // One that was added as a planting gets its clearing job with the rest of its dates.
  if (green?.state !== 'growing' || green.sown.id.endsWith(':green-manure-sown')) return [];
  const flowers = beforeItFlowers(green.sown.date);
  const next = needsItGone(job, flowers.from);
  const inTime = next && digInWindow(next.from);
  // Once the day has passed the job stays, overdue, for as long as the green manure does.
  const window = inTime && inTime.to < flowers.to ? inTime : flowers;
  return [
    make(
      job,
      `dig-in:${green.sown.id}`,
      `Dig in the green manure in ${bed.name}`,
      window,
      'green-manure-dug-in',
      [
        ...(next ? [dueHere(next)] : []),
        text('Do it before it flowers, and about a month before anything is sown'),
      ],
      next,
    ),
  ];
}

// ── Lime and feed ────────────────────────────────────────────────────────────

/**
 * When a bed is empty before a crop goes in, ending far enough ahead of whatever is next. Stops at
 * the first crop with no known end.
 */
function gapsBefore(
  job: Job,
  use: Coming,
  leadDays: number,
  bothers: (crop: Crop) => boolean = () => false,
): DateWindow[] {
  // What grows in the other half of the bed is not in the way, unless the job would harm it.
  const isClear = (crop: Crop, region: Shape | undefined) =>
    apart(region, use.planting.region) && !bothers(crop);
  let free = job.workable;
  for (const { crop, region, to } of job.growing) {
    if (isClear(crop, region)) continue;
    if (!to) return [];
    free = later(free, to);
  }
  const gaps: DateWindow[] = [];
  for (const u of job.coming) {
    if (isClear(u.crop, u.planting.region)) continue;
    const isLast = u === use;
    gaps.push({ from: free, to: addDays(u.from, isLast ? -leadDays : -FEED_LEAD_DAYS) });
    if (isLast || !u.to) break;
    free = later(free, u.to);
  }
  return gaps;
}

/** The usual season for a job, in a gap if there is one then, or else as late as it still helps. */
function season(
  use: Coming,
  [start, end]: [MonthDay, MonthDay],
  gaps: DateWindow[],
  today: ISODate,
): DateWindow | null {
  const year = yearOf(use.from);
  const opens = onYear(start, start > end ? year - 1 : year);
  const closes = onYear(end, year);
  const usual = gaps.map((g) => ({ from: later(opens, g.from), to: sooner(closes, g.to) }));
  const after = gaps.map((g) => ({ from: later(addDays(closes, 1), g.from), to: g.to }));
  return openWindow([...usual, ...after], today);
}

const within = (use: Coming, today: ISODate) => use.from <= addDays(today, LOOK_AHEAD_DAYS);

/** Lime, or a pH test when nobody knows whether it is needed, for the first crop that asks. */
function limeJob(job: Job): Task[] {
  const { bed, ledger, amendments, coming, today } = job;
  for (const use of coming.filter((u) => within(u, today))) {
    const advice = conditionRules(bed, amendments, use.crop, use.from).find(
      (a) => a.rule === 'lime-first' || (a.rule === 'too-acid' && a.action),
    );
    if (!advice?.action) continue;
    const testing = advice.action === 'ph-test';
    // Neither works soon after manure: a test misleads, and lime wastes the nitrogen.
    const upset = latest(ledger, testing ? upsetsPh : ['manure'], today, PH_SETTLES_DAYS);
    const wait = upset ? addDays(upset.date, PH_SETTLES_DAYS) : today;
    const beforeScab = ({ from, to }: DateWindow): DateWindow => {
      const next = coming.find((u) => isPotato(u.crop) && u.from > from);
      return { from, to: next ? sooner(to, addDays(next.from, -LIME_BEFORE_POTATOES_DAYS)) : to };
    };
    // Soil can be tested with crops in it, but only limed when it is empty.
    const gaps = (lead: number) =>
      testing
        ? [{ from: wait, to: addDays(use.from, -lead) }]
        : gapsBefore(job, use, lead, isPotato).map((g) =>
            beforeScab({ from: later(wait, g.from), to: g.to }),
          );
    const inTime = season(use, ['11-01', '02-28'], gaps(LIME_LEAD_DAYS), today);
    const window =
      inTime ??
      (testing ? null : season(use, ['11-01', '02-28'], gaps(LATE_LIME_LEAD_DAYS), today));
    if (!window) continue;
    return [
      make(
        job,
        `${testing ? 'ph' : 'lime'}:${bed.id}:${yearOf(use.from)}`,
        testing ? `Test the soil pH in ${bed.name}` : `Lime ${bed.name}`,
        window,
        advice.action,
        [
          dueHere(use),
          ...advice.reasons,
          ...(testing
            ? [text('Test before you feed or lime, because both upset the reading')]
            : []),
          ...(inTime ? [] : [text('Lime works slowly, so the sooner the better')]),
        ],
        use,
      ),
    ];
  }
  return [];
}

/** Manure or compost for the first hungry crop. `lime` is the bed's own lime job, if it has one. */
function feedJob(job: Job, lime: Task | undefined): Task[] {
  const { bed, amendments, today } = job;
  const ahead = job.coming.filter((u) => within(u, today));
  for (const use of ahead) {
    const rules = conditionRules(bed, amendments, use.crop, use.from);
    const advice = rules.find((a) => a.rule === 'feed-first');
    if (!advice) continue;
    const opens = SANDY.includes(bed.soil) ? '02-01' : '10-01';
    const when = season(use, [opens, '03-31'], gapsBefore(job, use, FEED_LEAD_DAYS), today);
    if (!when) continue;
    // Compost is the safe choice near lime, and before crops that fork or rot in manured ground.
    const roots = ahead.find(
      (u) => u.crop.manure === 'avoid-fresh' && u.from < addDays(when.to, MANURE_BEFORE_ROOTS_DAYS),
    );
    const compost = roots !== undefined || isNearLime(job, when, lime);
    return [
      make(
        job,
        `feed:${bed.id}:${yearOf(use.from)}`,
        `Add ${compost ? 'compost' : 'manure'} to ${bed.name}`,
        when,
        compost ? 'compost' : 'manure',
        [
          dueHere(use),
          ...advice.reasons,
          text(
            roots
              ? `Not manure, because ${roots.crop.name} is planned here too${isRoot(roots.crop) ? '. Leave it on the surface' : ''}`
              : compost
                ? 'Not manure, because of the lime'
                : 'Garden compost does as well',
          ),
        ],
        use,
      ),
    ];
  }
  return [];
}

/** Whether lime is on the bed, or due on it, within three months of these dates. */
function isNearLime({ ledger, today }: Job, { from, to }: DateWindow, lime?: Task): boolean {
  const limed = latest(ledger, ['lime'], today, LIME_MANURE_GAP_DAYS);
  if (limed && from < addDays(limed.date, LIME_MANURE_GAP_DAYS)) return true;
  if (!lime || isTest(lime)) return false;
  return (
    lime.window.from < addDays(to, LIME_MANURE_GAP_DAYS) &&
    from < addDays(lime.window.to, LIME_MANURE_GAP_DAYS)
  );
}

// ── Winter ───────────────────────────────────────────────────────────────────

/**
 * A bed that stands empty all winter loses goodness to the rain. Sow a green manure while there is
 * time (the RHS sows rye and field beans from September), and after that cover the soil.
 */
function winterJob(job: Job): Task[] {
  const { bed, ledger, growing, coming, today } = job;
  const month = monthOf(today);
  if (month > 1 && month < 8) return [];
  const winter = month >= 8 ? yearOf(today) : yearOf(today) - 1;
  if (coming.some((u) => u.from < `${winter + 1}-02-15`)) return [];
  let empty = `${winter}-09-01`;
  for (const { to } of growing) {
    if (!to || to > `${winter + 1}-01-15`) return [];
    empty = later(empty, to);
  }
  const { cover, mulch } = surfaceOn(bed, job.amendments, today);
  const dressed = latest(ledger, ['manure', 'compost'], today, 150);
  if (cover !== 'open' || mulch !== 'none' || dressed || greenManureOn(ledger, today)) return [];

  const why = text('Winter rain washes goodness out of bare soil');
  const lastSowing = `${winter}-10-31`;
  if (empty <= `${winter}-10-24` && today <= lastSowing) {
    return [
      make(
        job,
        `sow-green-manure:${bed.id}:${winter}`,
        `Sow a green manure in ${bed.name}`,
        { from: empty, to: lastSowing },
        'green-manure-sown',
        [why, text('Grazing rye and field beans both stand the winter')],
      ),
    ];
  }
  const window = { from: later(empty, `${winter}-11-01`), to: `${winter + 1}-01-31` };
  const until = coming[0] ? ` until ${formatMonth(coming[0].from)}` : '';
  return [
    make(job, `cover:${bed.id}:${winter}`, `Cover ${bed.name} for the winter`, window, 'mulch', [
      why,
      text(`Compost, cardboard or a sheet will protect it${until}`),
    ]),
  ];
}
