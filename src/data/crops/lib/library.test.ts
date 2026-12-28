import { describe, expect, it } from 'vitest';
import { addDays, daysBetween, monthOf } from '../../../domain/dates';
import {
  bestWays,
  type CropChoice,
  firstStage,
  lastStartDate,
  methodOf,
  referenceFrost,
  startWindow,
} from '../../../domain/schedule';
import { isForBeds } from '../../../domain/spacing';
import {
  type Crop,
  CropSchema,
  type DateWindow,
  type FrostDates,
  firstStageOf,
  RotationGroupSchema,
} from '../../../domain/types';
import { builtInCrops, cropFiles } from '..';
import { careDates, type Grown, grow } from './calendar';

/** The sources' own growing year: frost over by mid-May, and likely again from mid-October. */
const usual = referenceFrost(2027);
const place = (springDays: number, autumnDays: number): FrostDates => ({
  ...usual,
  lastMedian: addDays(usual.lastMedian, springDays),
  lastSafe: addDays(usual.lastSafe, springDays),
  lastGrassSafe: addDays(usual.lastGrassSafe, springDays),
  firstSafe: addDays(usual.firstSafe, autumnDays),
  firstMedian: addDays(usual.firstMedian, autumnDays),
});
const colder = place(21, -14);
const milder = place(-35, 21);

const crops = builtInCrops;
const ids = new Set(crops.map((c) => c.id));
const groups = new Set<string>(RotationGroupSchema.options);

/** Lists every offender in one failure message, rather than stopping at the first. */
const problemsIn = (check: (crop: Crop) => (string | false | undefined)[]) =>
  crops.flatMap((crop) =>
    check(crop)
      .filter((p): p is string => Boolean(p))
      .map((p) => `${crop.id}: ${p}`),
  );

/** Every way of growing every crop and variety, resolved for one place. */
const problemsGrowing = (
  frost: FrostDates,
  check: (grown: Grown, choice: CropChoice) => (string | false | undefined)[],
) =>
  problemsIn((crop) =>
    crop.methods.flatMap((method) =>
      [undefined, ...crop.varieties].flatMap((variety) => {
        const choice = { crop, method, variety };
        return check(grow(choice, frost), choice)
          .filter((p): p is string => Boolean(p))
          .map((p) => `${method.id}${variety ? ` ${variety.name}` : ''} ${p}`);
      }),
    ),
  );

describe('crop library', () => {
  it('has the crops the starter plot needs', () => {
    for (const id of [
      'parsnip',
      'leek',
      'purple-sprouting-broccoli',
      'rhubarb',
      'strawberry',
      'apple',
      'plum',
    ]) {
      expect(ids).toContain(id);
    }
  });

  it('fits the schema, in a file named after the crop', () => {
    const bad = Object.entries(cropFiles).flatMap(([path, crop]) => {
      const parsed = CropSchema.safeParse(crop);
      const issues = parsed.success
        ? []
        : parsed.error.issues.map((i) => `${path}: ${i.path.join('.')} ${i.message}`);
      return path === `./${crop.id}.ts` ? issues : [...issues, `${path}: holds ${crop.id}`];
    });
    expect(bad).toEqual([]);
    expect(ids.size).toBe(crops.length);
  });

  it('never gives a crop one of its varieties as another name', () => {
    const plain = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, '');
    expect(
      problemsIn((c) => {
        const own = new Set(c.varieties.map((v) => plain(v.name)));
        return c.aliases.filter((a) => own.has(plain(a)));
      }),
    ).toEqual([]);
  });

  it('gives varieties, methods and names no duplicates', () => {
    const repeats = (list: string[]) => list.filter((x, i) => list.indexOf(x) !== i);
    expect(
      problemsIn((c) => [
        ...repeats(c.varieties.map((v) => v.id)),
        ...repeats(c.methods.map((m) => m.id)),
        ...repeats([c.name, ...c.aliases].map((a) => a.toLowerCase())),
      ]),
    ).toEqual([]);
  });

  it('gives each method one window that suits its anchor', () => {
    const shift = { 'last-frost': 'with-frost', 'first-frost': 'against-frost', fixed: 'none' };
    expect(
      problemsIn((c) =>
        c.methods.flatMap((m) => [
          (m.anchor === 'fixed') !== Boolean(m.sowDates) && `${m.id} needs sowDates only if fixed`,
          (m.anchor === 'fixed') === Boolean(m.sowWeeks) && `${m.id} needs sowWeeks unless fixed`,
          m.frostShift !== shift[m.anchor] && `${m.id} has the wrong frostShift`,
          m.sowWeeks && m.sowWeeks[0] > m.sowWeeks[1] && `${m.id} sowWeeks runs backwards`,
          m.id.endsWith('indoor-sow') && !m.weeksToTransplant && `${m.id} never plants out`,
          firstStageOf[m.id] === 'plantOut' &&
            Boolean(m.weeksToTransplant ?? m.plantOutWeeks) &&
            `${m.id} is already planted out`,
        ]),
      ),
    ).toEqual([]);
  });

  it('gives a variety ways of growing that its crop has, inside the time for them', () => {
    const times = (choice: CropChoice) => ({
      from: startWindow(choice, usual, 2027).from,
      to: lastStartDate(choice, usual, 2027),
    });
    expect(
      problemsIn((crop) =>
        crop.varieties.flatMap((variety) => {
          const own = variety.methods ?? [];
          const ways = own.map(({ id }) => id);
          return [
            new Set(ways).size < ways.length && `${variety.name} has a way twice`,
            own.length > 0 && own.every((w) => w.secondBest) && `${variety.name} is for no way`,
            ...own.flatMap((way) => {
              const method = crop.methods.find(({ id }) => id === way.id);
              if (!method) return `${variety.name} has no ${way.id} in its crop`;
              const [its, all] = [times({ crop, variety, method }), times({ crop, method })];
              return [
                way.sowWeeks && !method.sowWeeks && `${variety.name} counts ${way.id} in weeks`,
                way.sowDates && !method.sowDates && `${variety.name} gives ${way.id} dates`,
                !(way.sowWeeks ?? way.sowDates) &&
                  Boolean(way.lastSowWeeks ?? way.lastSowDate) &&
                  `${variety.name} has a last day for ${way.id} but no window`,
                (its.from < all.from || its.to > all.to || its.from >= its.to) &&
                  `${variety.name} has ${way.id} from ${its.from} to ${its.to}`,
              ];
            }),
          ];
        }),
      ),
    ).toEqual([]);
  });

  it('says of every variety which ways suit it, once that differs between them', () => {
    // Only then can the app name the ones to look for.
    const isPicky = ({ methods, varieties }: Crop) =>
      varieties.some((variety) => variety.methods && variety.methods.length < methods.length);
    expect(
      problemsIn((crop) =>
        isPicky(crop) ? crop.varieties.map((v) => !v.methods && `${v.name} does not say`) : [],
      ),
    ).toEqual([]);
  });

  it('puts the stages in order for every variety, in mild, usual and cold places', () => {
    const backwards = (w: DateWindow | undefined) => w && w.from > w.to;
    for (const frost of [milder, usual, colder]) {
      expect(
        problemsGrowing(frost, ({ start, plantOut, firstHarvest, harvest }) => {
          const inGround = plantOut ?? start;
          return [
            backwards(start) && `start ${start.from} to ${start.to}`,
            backwards(plantOut) && `plant out ${plantOut?.from} to ${plantOut?.to}`,
            backwards(firstHarvest) && `first harvest ${firstHarvest.from} to ${firstHarvest.to}`,
            backwards(harvest) && `harvest ${harvest.from} to ${harvest.to}`,
            plantOut && plantOut.from <= start.from && 'planted out before sowing',
            daysBetween(inGround.from, firstHarvest.from) < 14 &&
              `picked ${firstHarvest.from}, in the ground ${inGround.from}`,
          ];
        }),
      ).toEqual([]);
    }
  });

  it('gives varieties believable harvest times beside their crop', () => {
    expect(
      problemsGrowing(usual, ({ start, firstHarvest }, { crop, method, variety }) => {
        if (!variety) return [];
        const plain = grow({ crop, method }, usual);
        // One that is sown later than the rest crops later by as much.
        const later = daysBetween(plain.start.from, start.from);
        const apart = daysBetween(plain.firstHarvest.from, firstHarvest.from) - later;
        const furthest = crop.perennial || method.harvestDates ? 120 : 75;
        return [Math.abs(apart) > furthest && `crops ${apart} days from the rest`];
      }),
    ).toEqual([]);
  });

  it('puts care jobs between sowing and the end of the crop', () => {
    const lifted = (c: Crop) => c.harvest.style === 'once' || c.harvest.style === 'store';
    for (const frost of [milder, usual, colder]) {
      expect(
        problemsGrowing(frost, (r, choice) =>
          careDates(choice, r).flatMap(({ name, when }) => {
            // Chitting and soil jobs come a few weeks before the first stage. Nothing else does.
            // Clearing up comes in the two weeks after the last.
            const tidy = choice.crop.care.some(
              (c) => c.name === name && c.afterStage === 'lastHarvest' && c.offsetDays <= 14,
            );
            if (tidy) return [];
            const end = lifted(choice.crop) ? r.firstHarvest : r.harvest;
            return [
              daysBetween(when.from, r.start.from) > 42 && `"${name}" falls on ${when.from}`,
              (when.from > end.from && lifted(choice.crop)) || when.to > end.to
                ? `"${name}" falls on ${when.from} to ${when.to}, harvest ${end.from} to ${end.to}`
                : false,
            ];
          }),
        ),
      ).toEqual([]);
    }
  });

  it('names what can hold a crop up, the usual one first', () => {
    expect(
      problemsIn((crop) => {
        const { height, varieties, supports = [], care, perennial } = crop;
        const isTall = [height, ...varieties.map(({ overrides }) => overrides?.height)].some(
          (one) => one?.needsSupport,
        );
        const jobs = [...care, ...(perennial?.yearlyCare ?? [])].filter((c) => c.putsUpSupport);
        return [
          // A young tree has a stake of its own.
          isTall && isForBeds(crop) && supports.length === 0 && 'has nothing to hold it up',
          new Set(supports).size < supports.length && 'names one twice',
          jobs.length > 1 && 'is held up by two jobs',
          jobs.length > 0 && supports.length === 0 && 'has a job for something it does not have',
        ];
      }),
    ).toEqual([]);
  });

  /**
   * The dates for an ordinary inland town, from its own weather record (research 03 §4.2), against
   * what the RHS prints for the country. Counted from the air frosts, they came out weeks early in
   * spring and a month late in autumn.
   */
  it.each([
    ['potato-first-early', 'tubers', '03-20', '04-10'],
    ['potato-second-early', 'tubers', '04-01', '04-26'],
    ['potato-maincrop', 'tubers', '04-13', '05-10'],
    ['dwarf-french-bean', 'indoor-sow', '04-23', '06-20'],
    ['dwarf-french-bean', 'direct-sow', '05-20', '07-05'],
    ['runner-bean', 'indoor-sow', '04-15', '05-31'],
    ['courgette', 'indoor-sow', '04-15', '05-10'],
    ['outdoor-cucumber', 'indoor-sow', '04-23', '05-31'],
    ['pumpkin', 'indoor-sow', '04-14', '05-20'],
    ['tomato', 'indoor-sow', '03-20', '04-10'],
    ['carrot', 'direct-sow', '03-31', '07-10'],
    ['chard', 'direct-sow', '04-01', '07-31'],
    ['celery', 'indoor-sow', '03-13', '04-12'],
    ['broad-bean', 'autumn-direct-sow', '10-20', '11-20'],
  ] as const)('starts %s (%s) when the RHS does, in the Midlands', (id, methodId, from, to) => {
    const midlands: FrostDates = {
      lastMedian: '2027-04-16',
      lastSafe: '2027-05-06',
      lastGrassSafe: '2027-05-16',
      firstSafe: '2027-10-11',
      firstMedian: '2027-11-16',
      source: 'computed',
      years: 30,
    };
    const crop = crops.find((c) => c.id === id) as Crop;
    const open = startWindow({ crop, method: methodOf(crop, methodId) }, midlands, 2027);
    expect(open.from >= `2027-${from}`, `from ${open.from}`).toBe(true);
    expect(open.to <= `2027-${to}`, `to ${open.to}`).toBe(true);
  });

  it('keeps tender plants in until the safe frost date', () => {
    expect(
      problemsIn((c) =>
        c.hardiness === 'hardy'
          ? []
          : c.methods.map((m) => {
              // Tubers go in earlier because their shoots take weeks to reach the surface.
              if (m.id === 'tubers') {
                return (m.sowWeeks?.[0] ?? 0) < -8 && 'tubers would come up into hard frost';
              }
              if (m.anchor === 'fixed') return false;
              const { start, plantOut } = grow({ crop: c, method: m }, usual);
              const out = plantOut ?? start;
              return (
                out.from < (c.hardiness === 'tender' ? usual.lastGrassSafe : usual.lastSafe) &&
                `${m.id} goes out ${out.from}`
              );
            }),
      ),
    ).toEqual([]);
  });

  it('ignores frost for crops planted by the calendar', () => {
    const fixed = crops.flatMap((c) =>
      c.methods.filter((m) => m.anchor === 'fixed').map((m) => ({ c, m })),
    );
    expect(fixed.length).toBeGreaterThan(0);
    for (const { c, m } of fixed) {
      const choice = { crop: c, method: m };
      expect(grow(choice, colder)).toEqual(grow(choice, usual));
    }
  });

  it('sows later in spring and earlier in autumn where frost is worse', () => {
    for (const c of crops) {
      for (const m of c.methods) {
        const shift = daysBetween(
          grow({ crop: c, method: m }, usual).start.from,
          grow({ crop: c, method: m }, colder).start.from,
        );
        const expected = { 'last-frost': 21, 'first-frost': -14, fixed: 0 }[m.anchor];
        expect({ crop: c.id, method: m.id, shift }).toEqual({
          crop: c.id,
          method: m.id,
          shift: expected,
        });
      }
    }
  });

  it('crops autumn sowings the following year', () => {
    expect(
      problemsIn((c) =>
        c.methods
          .filter((m) => m.id.startsWith('autumn-'))
          .flatMap((m) => {
            const { start, harvest } = grow({ crop: c, method: m }, usual);
            return [
              monthOf(start.from) < 7 && `${m.id} starts ${start.from}`,
              harvest.from < '2028-01-01' && `${m.id} harvested ${harvest.from}`,
            ];
          }),
      ),
    ).toEqual([]);
  });

  it('says when perennials crop, and only them', () => {
    expect(
      problemsIn((c) => [
        (c.lifecycle === 'perennial') !== Boolean(c.perennial) && 'perennial details do not match',
        c.perennial && c.perennial.harvestWindows.length === 0 && 'has no harvest window',
        c.perennial && c.perennial.yearlyCare.length === 0 && 'has no yearly care',
      ]),
    ).toEqual([]);
  });

  it('does not bring a job for new plants round every year', () => {
    expect(
      problemsIn((c) =>
        (c.perennial?.yearlyCare ?? []).map(
          ({ name, note = '' }) =>
            /\bfirst (year|spring|summer|autumn|winter)\b|after planting/i.test(note) &&
            `"${name}" belongs in care, counted from planting`,
        ),
      ),
    ).toEqual([]);
  });

  it('offers repeat sowings only where they can work', () => {
    expect(
      problemsIn((c) => {
        const { succession } = c;
        if (!succession) return [];
        const method = c.methods.find((m) => !m.id.startsWith('autumn-'));
        const room = method ? grow({ crop: c, method }, usual).start : undefined;
        const needed = succession.intervalDays * (succession.maxSowings - 1);
        return [
          Boolean(c.perennial) && 'is a perennial',
          room && daysBetween(room.from, room.to) < needed * 0.6 && 'has too short a sowing season',
        ];
      }),
    ).toEqual([]);
  });

  it('has believable water, size and timing figures', () => {
    expect(
      problemsIn((c) => {
        const [lo, hi] = c.daysToMaturity;
        const life = c.water.stageDays.reduce((a, b) => a + b, 0);
        const [ini, mid, end] = c.water.kc;
        return [
          lo > hi && 'days to maturity run backwards',
          mid < ini && 'uses less water full grown than as a seedling',
          (mid > 1.2 || Math.min(ini, mid, end) < 0.25) && 'crop coefficient out of range',
          c.water.rootDepthCm < 15 && 'roots too shallow',
          !c.perennial &&
            (life < lo * 0.9 || life > hi + c.harvest.durationDays + 60) &&
            `water stages last ${life} days`,
          c.spacing.inRowCm > c.spacing.betweenRowCm && 'rows closer than the plants in them',
          c.thermal && c.thermal.gddToMaturity[0] < 100 && 'thermal time not filled in',
          !/^#[0-9A-F]{6}$/.test(c.colour) && 'colour is not #RRGGBB',
        ];
      }),
    ).toEqual([]);
  });

  it('lists milestones in the order they happen', () => {
    expect(
      problemsIn((c) => {
        const days = (c.milestones ?? []).map((m) => m.daysToFirstHarvest);
        return [
          days.some(([lo, hi]) => lo > hi) && 'a milestone range runs backwards',
          days.some(([, hi], i) => i > 0 && hi > (days[i - 1]?.[1] ?? 0)) &&
            'milestones out of order',
          !c.perennial &&
            days.some(([, hi]) => hi > Math.max(...c.daysToMaturity)) &&
            'a milestone comes before sowing',
        ];
      }),
    ).toEqual([]);
  });

  it('points at crops and rotation groups that exist', () => {
    expect(
      problemsIn((c) =>
        [...c.goodAfter, ...c.goodBefore].map(
          (ref) => !groups.has(ref) && !ids.has(ref) && `names ${ref}`,
        ),
      ),
    ).toEqual([]);
  });

  it('gives a source for everything it calls reviewed', () => {
    expect(
      problemsIn((c) => [
        c.quality === 'reviewed' && c.sources.length === 0 && 'has no source',
        ...c.sources.map((s) => !URL.canParse(s) && `bad source ${s}`),
      ]),
    ).toEqual([]);
  });

  it('writes plain copy', () => {
    const text = (c: Crop) =>
      JSON.stringify([
        c.notes,
        c.harvest,
        c.care,
        c.milestones,
        c.perennial,
        c.protection,
        c.varieties,
      ]);
    expect(
      problemsIn((c) => [
        /[—!;]|\s-\s/.test(text(c)) && 'has a dash, semicolon or exclamation mark',
      ]),
    ).toEqual([]);
  });

  describe('knows what gardeners check first', () => {
    const grown = (id: string, methodId: string, variety?: string, frost = usual) => {
      const crop = crops.find((c) => c.id === id);
      const method = crop?.methods.find((m) => m.id === methodId);
      const named = crop?.varieties.find((v) => v.name === variety);
      if (!crop || !method || (variety && !named)) throw new Error(`no ${id} ${methodId}`);
      const choice = { crop, method, variety: named };
      return { choice, ...grow(choice, frost) };
    };

    it.each([
      ['carrot', 'direct-sow', 'Adelaide', 'Autumn King 2'],
      ['leek', 'indoor-sow', 'Stamford', 'Bandit'],
      ['pea', 'direct-sow', 'Kelvedon Wonder', 'Alderman'],
      ['summer-cabbage', 'indoor-sow', 'Hispi', 'Stonehead'],
      ['purple-sprouting-broccoli', 'indoor-sow', 'Rudolph', 'Claret'],
      ['strawberry', 'autumn-plants', 'Honeoye', 'Florence'],
      ['apple', 'bare-root', 'Discovery', 'Braeburn'],
      ['plum', 'bare-root', 'Czar', "Marjorie's Seedling"],
    ])('early varieties of %s come before late ones', (id, method, early, late) => {
      const first = grown(id, method, early).firstHarvest.from;
      expect(first < grown(id, method, late).firstHarvest.from).toBe(true);
    });

    it('frost ends what it kills', () => {
      for (const frost of [milder, usual, colder]) {
        expect(
          problemsGrowing(frost, ({ harvest }, { crop }) => [
            crop.hardiness === 'tender' &&
              crop.category !== 'green-manure' &&
              harvest.to > frost.firstSafe &&
              `picked until ${harvest.to}`,
          ]),
        ).toEqual([]);
      }
    });

    it('seedlings raised in modules are not thinned', () => {
      const thinned = (id: string, method: string) => {
        const { choice, ...rest } = grown(id, method);
        return careDates(choice, rest).some((c) => c.name.startsWith('Thin'));
      };
      expect(thinned('beetroot', 'direct-sow')).toBe(true);
      expect(thinned('beetroot', 'indoor-sow')).toBe(false);
    });

    /** What is sown where it grows and has no thinning job, on purpose. */
    const NOT_THINNED: Record<string, string> = {
      'broad-bean': 'one seed to a plant',
      'climbing-french-bean': 'one seed to a plant',
      'dwarf-french-bean': 'one seed to a plant',
      'runner-bean': 'one seed to a plant',
      pea: 'grows well crowded',
      mangetout: 'grows well crowded',
      'spring-onion': 'grows well crowded',
      leek: 'sown thinly in a seedbed, and sorted when they are moved',
    };

    it('every crop sown in the ground is thinned, or there is a reason not to', () => {
      const missing = crops
        .filter((crop) => crop.category !== 'green-manure' && !NOT_THINNED[crop.id])
        .flatMap((crop) =>
          crop.methods
            .filter((method) => firstStage(method) === 'sowDirect')
            .filter(
              (method) =>
                !careDates({ crop, method }, grow({ crop, method }, usual)).some((c) =>
                  c.name.startsWith('Thin'),
                ),
            )
            .map((method) => `${crop.id} ${method.id}`),
        );
      expect(missing).toEqual([]);
    });

    it('nothing is thinned before it can have come up', () => {
      const early = crops.flatMap((crop) =>
        crop.methods
          .filter((method) => firstStage(method) === 'sowDirect')
          .flatMap((method) => {
            const [thin] = crop.care.filter((c) => c.name.startsWith('Thin'));
            const up = method.germinationDays?.[1] ?? 0;
            return thin && thin.offsetDays < up ? [`${crop.id} ${method.id}`] : [];
          }),
      );
      expect(early).toEqual([]);
    });

    it('pumpkins and squashes are pinched out while the fruit still has weeks to ripen', () => {
      for (const id of ['pumpkin', 'winter-squash']) {
        for (const method of ['direct-sow', 'indoor-sow', 'plants']) {
          const { choice, ...rest } = grown(id, method);
          const jobs = careDates(choice, rest);
          const day = (name: string) => jobs.find((c) => c.name === name)?.when.from ?? '';
          expect(day('Pinch out the tips') < day('Lift the fruit off the soil')).toBe(true);
          expect(day('Pinch out the tips') < '2027-08-20').toBe(true);
        }
      }
    });

    it('broad beans lose their tips between flowering and picking', () => {
      for (const method of ['direct-sow', 'indoor-sow', 'autumn-direct-sow']) {
        const { choice, ...rest } = grown('broad-bean', method);
        const tips = careDates(choice, rest).find((c) => c.name === 'Pinch out the tips');
        const before = daysBetween(tips?.when.from ?? '', rest.firstHarvest.from);
        expect(before).toBeGreaterThan(10);
        expect(before).toBeLessThan(35);
      }
    });

    it('a plant bought in is ready no later than one raised at home and planted the same day', () => {
      const wait = (method: string) => {
        const { start, plantOut = start, firstHarvest } = grown('courgette', method);
        return daysBetween(plantOut.from, firstHarvest.from);
      };
      expect(Math.abs(wait('plants') - wait('indoor-sow'))).toBeLessThanOrEqual(7);
    });
  });

  it('reads as a sensible calendar', async () => {
    const day = (iso: string) => {
      const months = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
      const nextYear = iso.slice(0, 4) === '2027' ? '' : `'${iso.slice(2, 4)}`;
      return `${Number(iso.slice(8))} ${months[monthOf(iso) - 1]}${nextYear}`;
    };
    const span = (w: DateWindow | undefined) => (w ? `${day(w.from)} to ${day(w.to)}` : '');
    const sorted = [...crops].sort((a, b) => a.id.localeCompare(b.id, 'en'));

    const growing = sorted.flatMap((crop) =>
      crop.methods.map((method) => {
        const { start, plantOut, harvest } = grow({ crop, method }, usual);
        return [crop.id, method.id, span(start), span(plantOut), span(harvest)];
      }),
    );
    // Only varieties with their own timing, for the way of growing that they are meant for.
    const varieties = sorted.flatMap((crop) =>
      crop.varieties
        .filter((v) => v.harvestDates ?? v.daysToMaturity)
        .map((variety) => {
          const method = bestWays({ crop, variety })[0] as Crop['methods'][number];
          const { firstHarvest, harvest } = grow({ crop, method, variety }, usual);
          return [crop.id, variety.name, span(firstHarvest), span(harvest)];
        }),
    );
    const seasons = sorted.flatMap((crop) =>
      crop.varieties.flatMap((variety) =>
        (variety.methods ?? []).map(({ id, secondBest }) => {
          const { start, harvest } = grow({ crop, variety, method: methodOf(crop, id) }, usual);
          const suits = secondBest ? 'second best' : 'best';
          return [crop.id, variety.name, id, suits, span(start), span(harvest)];
        }),
      ),
    );
    const care = sorted.flatMap((crop) =>
      crop.methods.flatMap((method) => {
        const choice = { crop, method };
        return careDates(choice, grow(choice, usual)).map(({ name, when }) => [
          crop.id,
          method.id,
          name,
          span(when),
        ]);
      }),
    );

    const table = (rows: string[][]) => {
      const widths = rows[0]?.map((_, i) => Math.max(...rows.map((r) => r[i]?.length ?? 0)));
      return rows.map((r) =>
        r
          .map((cell, i) => cell.padEnd(widths?.[i] ?? 0))
          .join('  ')
          .trimEnd(),
      );
    };
    const lines = [
      `Every crop resolved for a last frost of ${usual.lastGrassSafe} and a first frost of ${usual.firstSafe}.`,
      '',
      ...table([
        ['Crop', 'Method', 'Sow or plant', 'Plant out', 'First to last harvest'],
        ...growing,
      ]),
      '',
      'Varieties with their own timing, for the first method that suits each.',
      '',
      ...table([['Crop', 'Variety', 'Harvest begins', 'First to last harvest'], ...varieties]),
      '',
      'Varieties where the season depends on which one it is, with the methods that suit them.',
      '',
      ...table([
        ['Crop', 'Variety', 'Method', 'Suits', 'Sow or plant', 'First to last harvest'],
        ...seasons,
      ]),
      '',
      'Care jobs.',
      '',
      ...table([['Crop', 'Method', 'Job', 'When'], ...care]),
    ];
    await expect(`${lines.join('\n')}\n`).toMatchFileSnapshot('calendar.txt');
  });
});
