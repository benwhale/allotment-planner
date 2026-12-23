import { describe, expect, it } from 'vitest';
import { daysBetween, monthOf } from '../../../domain/dates';
import {
  type Crop,
  CropSchema,
  type DateWindow,
  firstStageOf,
  RotationGroupSchema,
} from '../../../domain/types';
import { builtInCrops, cropFiles } from '..';
import { type Frosts, resolve } from './calendar';

/** The sources' own growing year: last frost mid-May, first frost mid-October. */
const usual: Frosts = { lastSafe: '2027-05-15', firstMedian: '2027-10-15' };
const colder: Frosts = { lastSafe: '2027-06-05', firstMedian: '2027-10-01' };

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

  it('puts the stages in order, for a usual and a colder site', () => {
    const backwards = (w: DateWindow | undefined) => w && w.from > w.to;
    for (const frosts of [usual, colder]) {
      expect(
        problemsIn((c) =>
          c.methods.flatMap((m) => {
            const { start, plantOut, harvest } = resolve(c, m, frosts);
            const inGround = plantOut ?? start;
            return [
              backwards(start) && `${m.id} start ${start.from} to ${start.to}`,
              backwards(plantOut) && `${m.id} plant out ${plantOut?.from} to ${plantOut?.to}`,
              backwards(harvest) && `${m.id} harvest ${harvest.from} to ${harvest.to}`,
              plantOut && plantOut.from <= start.from && `${m.id} planted out before sowing`,
              harvest.from <= inGround.from && `${m.id} harvested ${harvest.from} before it is in`,
            ];
          }),
        ),
      ).toEqual([]);
    }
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
              const { start, plantOut } = resolve(c, m, usual);
              const out = plantOut ?? start;
              return out.from < usual.lastSafe && `${m.id} goes out ${out.from}`;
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
      expect(resolve(c, m, colder)).toEqual(resolve(c, m, usual));
    }
  });

  it('sows later in spring and earlier in autumn where frost is worse', () => {
    for (const c of crops) {
      for (const m of c.methods) {
        const shift = daysBetween(
          resolve(c, m, usual).start.from,
          resolve(c, m, colder).start.from,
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
            const { start, harvest } = resolve(c, m, usual);
            return [
              monthOf(start.from) < 8 && `${m.id} starts ${start.from}`,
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

  it('offers repeat sowings only where they can work', () => {
    expect(
      problemsIn((c) => {
        const { succession } = c;
        if (!succession) return [];
        const method = c.methods.find((m) => !m.id.startsWith('autumn-'));
        const room = method ? resolve(c, method, usual).start : undefined;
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
          (ref) => !groups.has(ref) && !ids.has(ref) && !comingSoon.has(ref) && `names ${ref}`,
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

  it('reads as a sensible calendar', async () => {
    const day = (iso: string) => {
      const months = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
      const nextYear = iso.slice(0, 4) === '2027' ? '' : `'${iso.slice(2, 4)}`;
      return `${Number(iso.slice(8))} ${months[monthOf(iso) - 1]}${nextYear}`;
    };
    const span = (w: DateWindow | undefined) => (w ? `${day(w.from)} to ${day(w.to)}` : '');
    const rows = [...crops]
      .sort((a, b) => a.id.localeCompare(b.id, 'en'))
      .flatMap((c) =>
        c.methods.map((m) => {
          const { start, plantOut, harvest } = resolve(c, m, usual);
          return [c.id, m.id, span(start), span(plantOut), span(harvest)];
        }),
      );
    const table = [
      ['Crop', 'Method', 'Sow or plant', 'Plant out', 'First to last harvest'],
      ...rows,
    ];
    const widths = [0, 1, 2, 3, 4].map((i) => Math.max(...table.map((r) => r[i]?.length ?? 0)));
    const lines = table.map((r) =>
      r
        .map((cell, i) => cell.padEnd(widths[i] ?? 0))
        .join('  ')
        .trimEnd(),
    );
    const intro = `Every crop resolved for a last frost of ${usual.lastSafe} and a first frost of ${usual.firstMedian}.`;
    await expect(`${[intro, '', ...lines].join('\n')}\n`).toMatchFileSnapshot('calendar.txt');
  });
});

/** Named by a crop in the first batch and due in the second (docs/04-build-plan.md, C1 PR 2). */
const comingSoon = new Set(['kale', 'dwarf-french-bean', 'pea', 'florence-fennel']);
