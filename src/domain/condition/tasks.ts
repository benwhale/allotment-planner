/** Seasonal jobs that get each bed's soil ready for what is planned in it. */
import { addDays, monthOf, onYear, yearOf } from '../dates';
import { localBedShape, samplePoints, type Vec } from '../geometry';
import { formatAbout, formatMonth } from '../reasons/format';
import { apart } from '../rotation/check';
import { dueInOn, groundUseOn, wentInOn } from '../rotation/ground';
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
  cutDownWindow,
  fullLedger,
  greenManureGround,
  greenManureOn,
  greenManuresOn,
  isFromPlanting,
  isOn,
  type LedgerLine,
  latest,
  ledgerFor,
  PH_SETTLES_DAYS,
  type SoilContext,
  surfaceOn,
  takesMost,
  turnedInOn,
  upsetsPh,
} from './ledger';
import {
  conditionRules,
  isFedByPlant,
  isPotato,
  isRoot,
  LIME_BEFORE_POTATOES_DAYS,
  LIME_MANURE_GAP_DAYS,
  MANURE_BEFORE_ROOTS_DAYS,
} from './rules';
import { needsTopUp, TOP_UP_CM, topUpLitres } from './top-up';

/** How far ahead a crop has to be planned before its soil jobs appear. */
const LOOK_AHEAD_DAYS = 365;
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
  from: ISODate | null;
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
 * Soil jobs for every bed: test or lime, manure or compost, cut down a green manure, top up a
 * no-dig bed, and cover ground that would stand empty over winter. None of them asks for digging,
 * because the plot is not dug. A job is listed before its window opens, and goes away once it is
 * logged. Keys stay the same from day to day. Sorted by when each can start.
 */
export function conditionTasks(ctx: SoilContext<Bed>, today: ISODate): Task[] {
  const { beds, plantings, crops } = ctx;
  const amendments = fullLedger(ctx);
  const tasks = beds
    .filter((bed) => bed.deletedAt === null)
    .flatMap((bed) => {
      const ledger = ledgerFor(bed.id, amendments, today);
      const uses = bedUses(bed.id, plantings, crops, ledger, today);
      const job: Job = { ctx, bed, ledger, amendments, today, ...uses };
      job.green = greenManureIn(job);
      const cut = cutDownJob(job);
      if (bed.use === 'perennial') return cut;
      const lime = limeJob(job);
      const feed = feedJob(job, lime[0]);
      const topUp = topUpJob(job, feed);
      // Manure or compost spread by the end of January protects the soil as well. There is still
      // time for a green manure before that.
      const spread = [...feed, ...topUp];
      const winter = winterJob(job).filter(
        (w) => !spread.some((s) => s.window.from <= w.window.to),
      );
      return [...cut, ...lime, ...feed, ...topUp, ...winter];
    })
    .sort((a, b) => a.window.from.localeCompare(b.window.from));

  // One test will do for the whole plot (see `phFor`).
  const firstTest = tasks.find(isTest);
  return tasks.filter((t) => !isTest(t) || t === firstTest);
}

const isTest = ({ action }: Task) =>
  action !== undefined && 'amendment' in action && action.amendment === 'ph-test';

interface Job {
  ctx: SoilContext<Bed>;
  bed: Bed;
  /** Up to today. */
  ledger: LedgerLine[];
  amendments: readonly LedgerLine[];
  today: ISODate;
  growing: Growing[];
  /** Soonest first. */
  coming: Coming[];
  green?: GreenManure | undefined;
}

/** What is in a bed today, and what is still to come. */
function bedUses(
  bedId: string,
  plantings: readonly Planting[],
  crops: SoilContext['crops'],
  ledger: LedgerLine[],
  today: ISODate,
): { growing: Growing[]; coming: Coming[] } {
  const growing: Growing[] = [];
  const coming: Coming[] = [];
  for (const planting of plantings) {
    const crop = crops(planting.cropId);
    if (!crop || planting.bedId !== bedId || planting.deletedAt !== null || planting.failed) {
      continue;
    }
    // A green manure is over when the ledger says so, whatever its own dates say.
    const green = ledger.find((a) => a.id === `${planting.id}:green-manure-sown`);
    if (green && turnedInOn(green, ledger)) continue;
    const use = groundUseOn(today, planting, crop);
    if (use.state === 'coming') coming.push({ ...use, planting, crop });
    if (use.state === 'in') growing.push({ ...use, crop, region: planting.region });
  }
  coming.sort((a, b) => a.from.localeCompare(b.from));
  return { growing, coming };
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

interface GreenManure {
  sown: LedgerLine;
  /** The spots that it is on. */
  ground: Vec[];
  /** When to cut it down. */
  window: DateWindow;
  /** What it has to make way for. */
  next?: Coming | undefined;
}

/**
 * The green manure in a bed that has to be cut down. One that was added as a planting is not here,
 * because it gets its clearing job with the rest of its dates.
 */
function greenManureIn(job: Job): GreenManure | undefined {
  const { ctx, bed, ledger, today } = job;
  const sown = greenManuresOn(ledger, today).findLast((a) => !isFromPlanting(a));
  if (!sown) return undefined;
  const { ground, since } = greenManureGround(sown, bed, ledger, ctx);
  const flowers = beforeItFlowers(sown.date);
  const next = needsItGone(job, sown, { ground, since, goes: flowers.from });
  const inTime = next && cutDownWindow(dueIn(next));
  // Once the day has passed the job stays, overdue, for as long as the green manure does.
  const { from, to } = inTime && inTime.to < flowers.to ? inTime : flowers;
  // For a crop that comes soon after the sowing there was never time enough.
  const window = { from: later(from, sown.date), to: later(to, sown.date) };
  return { sown, ground, window, next };
}

/** The day it was planned for, however late it is by now. */
const dueIn = ({ planting, from }: Coming): ISODate => dueInOn(planting) ?? from;

/**
 * The first crop that a green manure has to be cut down for. Garlic in part of the bed can stand
 * beside it, until crops take most of its ground between them or the time comes when it has to go
 * anyway. What goes in from then on is better off in ground that is clear already.
 */
function needsItGone(
  { ctx, bed, coming: planned }: Job,
  sown: LedgerLine,
  { ground, since, goes }: ReturnType<typeof greenManureGround> & { goes: ISODate },
): Coming | undefined {
  const follows = (p: Planting) => {
    const due = dueInOn(p);
    return due !== null && due > sown.date && ground.some((spot) => isOn(p, spot));
  };
  const coming = planned
    .filter((u) => follows(u.planting))
    .sort((a, b) => dueIn(a).localeCompare(dueIn(b)));
  // What must have gone in by now has taken its ground too, logged or not, and also once it is over.
  const isPlanned = new Set(planned.map((u) => u.planting));
  const wentIn = ctx.plantings.filter(
    (p) =>
      p.bedId === bed.id && p.deletedAt === null && !p.failed && !isPlanned.has(p) && follows(p),
  );
  const isTaken = (next: Coming[]) =>
    takesMost([...since, ...wentIn, ...next.map((u) => u.planting)], ground);
  const last = coming.find((u, i) => dueIn(u) >= goes || isTaken(coming.slice(0, i + 1)));
  return last && coming.find((u) => dueIn(u) >= cutDownWindow(dueIn(last)).from);
}

function cutDownJob(job: Job): Task[] {
  if (!job.green) return [];
  const { sown, window, next } = job.green;
  return [
    make(
      job,
      `dig-in:${sown.id}`, // as it was called when the first ones were ticked off
      `Cut down the green manure in ${job.bed.name}`,
      window,
      'green-manure-dug-in',
      [
        ...(next ? [dueHere(next)] : []),
        text('Do it before it flowers'),
        text('Leave it on the bed under cardboard for six to eight weeks before you plant'),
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
  // Where a green manure grows, it has to go first: all of it, or for this crop at least.
  const { green, today } = job;
  const isGreen = green?.ground.some((spot) => isOn(use.planting, spot));
  const cut = green && isGreen && sooner(green.window.from, cutDownWindow(dueIn(use)).from);
  let free = cut ? later(cut, today) : today;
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
    const autumn = yearOf(when.from) - (monthOf(when.from) >= 8 ? 0 : 1);
    const isTopUp = needsTopUp(bed, amendments, autumn, today);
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
          ...(isTopUp
            ? [text('It is the yearly top-up of a no-dig bed too, so spread it 2.5 to 5 cm deep')]
            : isFedByPlant(use.crop)
              ? [text('A bucketful for each plant is enough')]
              : []),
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

// ── Top up ───────────────────────────────────────────────────────────────────

/** A bed that was full all winter gets its compost when it is cleared, within so many days. */
const AFTER_CLEARING_DAYS = 28;

/**
 * The compost that a no-dig bed gets once a year, between the last picking of autumn and the
 * clearing of the winter crops in spring. It goes on when most of the ground is clear, so a bed that
 * is full of broad beans gets it after them. Manure or compost for a hungry crop does as well, so
 * there is one job and not two.
 */
function topUpJob(job: Job, feed: readonly Task[]): Task[] {
  const { ctx, bed, amendments, today } = job;
  const autumn = monthOf(today) >= 8 ? yearOf(today) : yearOf(today) - 1;
  const spring = `${autumn + 1}-03-31`;
  // While a green manure stands there is nothing to spread it on.
  if (!needsTopUp(bed, amendments, autumn, today) || job.green) return [];

  // What was in the bed before spring held it up until it was cleared.
  const cleared = ctx.plantings.flatMap((p) => {
    const [wentIn, { clear }] = [wentInOn(p), p.actual];
    const isHere = p.bedId === bed.id && p.deletedAt === null;
    if (!isHere || !wentIn || wentIn > spring || !clear || clear > today) return [];
    return [{ region: p.region, from: wentIn, to: clear }];
  });
  const ground = samplePoints(localBedShape(bed.shape));
  const inTheWay = [...cleared, ...job.growing].sort((a, b) =>
    (a.to ?? '~').localeCompare(b.to ?? '~'),
  );
  let from = SANDY.includes(bed.soil) ? `${autumn + 1}-02-01` : `${autumn}-11-01`;
  while (takesMost(inTheWay, ground)) {
    const first = inTheWay.shift();
    // What was sown since spring does without. The next compost comes soon enough after it.
    if (!first?.to || (first.from && first.from > spring)) return [];
    from = later(from, first.to);
  }

  const next = job.coming.find((_, i) => {
    const sofar = job.coming.slice(0, i + 1).map(({ planting }) => planting);
    return takesMost([...inTheWay.filter(({ to }) => !to || to > today), ...sofar], ground);
  });
  const closes = later(spring, addDays(from, AFTER_CLEARING_DAYS));
  const to = [`${autumn + 1}-07-31`, ...(next ? [addDays(next.from, -1)] : [])].reduce(
    sooner,
    closes,
  );
  const window = openWindow([{ from, to }], today);
  if (!window || feed.some((f) => f.window.from <= to)) return [];

  // One row stands for all the beds that are due, so every word of it has to fit each of them.
  return [
    make(job, `top-up:${bed.id}:${autumn}`, `Top up the mulch on ${bed.name}`, window, 'compost', [
      text('A no-dig bed gets 2.5 to 5 cm of compost on top each year'),
      text(`At ${TOP_UP_CM} cm, a square metre takes ${topUpLitres(1)} litres`),
      text('Spread it where the ground is clear'),
    ]),
  ];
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
  // What is left of a green manure that was cut down in autumn lies on the bed all winter.
  const littered = ledger.some(
    (a) => a.kind === 'green-manure-dug-in' && a.date >= `${winter}-09-01`,
  );
  if (cover !== 'open' || mulch !== 'none' || dressed || littered) return [];
  if (greenManureOn(ledger, today)) return [];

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
