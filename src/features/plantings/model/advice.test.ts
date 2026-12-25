import { describe, expect, it } from 'vitest';
import { builtInCatalogue } from '@/data/crops';
import { problemById } from '@/data/problems';
import { planFrom } from '@/domain/schedule';
import { firstEarlyPotato, frost, leek, parsnip, tomato } from '@/domain/schedule/test-crops';
import { aTree } from '@/domain/tasks/test-plot';
import type { Amendment, Bed, Crop, CropMethod } from '@/domain/types';
import { testBed, testProblemLog } from '@/test/growing';
import { adviceFor, type Records } from './advice';
import { type Neighbour, type Place, propose, usualWish, type Wish } from './propose';
import { proposalClear } from './subject';
import { aBed, aRow, day, libraryCrop, recordsOn, threeSisters } from './test-grown';
import type { Own } from './when';

const today = '2027-01-05';
const records = (over: Partial<Records> = {}) => recordsOn(today, over);
const place = (over: Partial<Place> = {}): Place => ({
  bed: aBed,
  neighbours: [],
  frost,
  today,
  ...over,
});
function advised(
  crop: Crop,
  {
    at = place(),
    wish = {},
    on = records(),
    use = 'annual',
  }: { at?: Place; wish?: Partial<Wish>; on?: Records; use?: Bed['use'] } = {},
) {
  const growing = { crop, variety: undefined };
  const proposal = propose(growing, { ...usualWish(growing, at, wish), ...wish }, at);
  return adviceFor(proposal, { ...aBed, use }, at, on);
}
const leeks = { crop: leek, method: leek.methods[0] as CropMethod };
const there = (over: Partial<Neighbour> = {}): Neighbour => ({
  id: 'a',
  noun: 'strawberries',
  from: null,
  until: null,
  soonest: null,
  ...over,
});
const amended = (kind: Amendment['kind'], date: string): Amendment => ({
  id: kind,
  bedId: 'bed',
  kind,
  date,
  createdAt: 0,
  updatedAt: 0,
  deletedAt: null,
  rev: 1,
});

describe('what to know before planting', () => {
  it('is nothing when nothing is wrong', () => {
    expect(advised(leek)).toEqual([]);
  });

  it('is that the family was here last year', () => {
    const plantings = [
      aRow(leek, {
        seasonYear: 2026,
        plan: {},
        actual: { plantOut: '2026-06-01', clear: '2026-12-20' },
      }),
    ];
    expect(advised(leek, { on: records({ plantings }) })).toMatchObject([
      { id: 'rotation', level: 'caution', title: 'Its family was here lately' },
    ]);
    expect(advised(leek, { on: records({ plantings }) })[0]?.detail).toMatch(/2026/);
    const older = plantings.map((p) => ({
      ...p,
      seasonYear: 2025,
      actual: { plantOut: '2025-06-01', clear: '2025-12-20' },
    }));
    expect(advised(leek, { on: records({ plantings: older }) })).toMatchObject([
      { id: 'rotation', level: 'caution', title: 'Its family was here lately' },
    ]);
    // Leeks that were only ever planned are no reason to wait.
    const never = [
      aRow(leek, { seasonYear: 2026, plan: planFrom(leeks, day('2026-03-20'), frost) }),
    ];
    expect(advised(leek, { on: records({ plantings: never }) })).toEqual([]);
  });

  it('is that roots fork in fresh manure, unless they are growing already', () => {
    const forking: Crop = { ...parsnip, manure: 'avoid-fresh' };
    const on = records({ amendments: [amended('manure', '2026-12-01')] });
    const found = advised(forking, { on });
    expect(found.some((a) => a.level !== 'tip')).toBe(true);
    const started = { as: 'sown', date: '2027-04-01' } as const;
    expect(advised(forking, { on, at: place({ today: '2027-05-01' }), wish: { started } })).toEqual(
      [],
    );
  });

  it('is what the bed is for, and what trees take from it, until something grows there', () => {
    const around = { ...records().around, trees: [aTree('t', { x: 100, y: 100 })] };
    const on = records({ around });
    expect(advised(leek, { on })).toMatchObject([
      { id: 'trees', level: 'caution', title: 'A tree stands in it' },
    ]);
    expect(advised(leek, { on, use: 'perennial' })).toMatchObject([
      { id: 'kept', level: 'avoid', title: 'Kept for its trees' },
    ]);
    const started = { as: 'planted', date: '2027-06-01' } as const;
    const at = place({ today: '2027-07-01' });
    expect(advised(leek, { on, use: 'perennial', at, wish: { started } })).toEqual([]);
  });

  it('is what the crop would share the ground with', () => {
    expect(advised(leek, { at: place({ neighbours: [there()] }) })).toMatchObject([
      {
        id: 'room',
        title: 'They would share the ground',
        detail: 'The bed has the strawberries in it.',
      },
    ]);
    const until = there({ noun: 'kale', until: '2027-10-02' });
    const region = { type: 'rect', x: 0, y: 0, w: 100, h: 120 } as const;
    const wish = { amount: { region }, start: day('2027-02-20') };
    expect(advised(leek, { at: place({ neighbours: [until] }), wish })).toMatchObject([
      { id: 'room', detail: 'This ground has the kale in it until about early Oct.' },
    ]);
  });

  it('is what it has to put up with among others, each of them by its name', () => {
    const among = threeSisters(today);
    const on = records({ crops: builtInCatalogue.crop, amendments: [amended('compost', today)] });
    const said = (cropId: string) =>
      advised(libraryCrop(cropId), { wish: { among }, on }).map(({ title, detail }) => [
        title,
        detail.replace(/about .+\./, 'about then.'),
      ]);
    expect(said('potato-maincrop')).toEqual([
      ['They would crowd each other', 'In the way of the winter squashes from about then.'],
      ['Short of light later on', 'In the shade of the sweetcorn from about then.'],
    ]);
    expect(said('pumpkin')).toEqual([
      ['No room left for them', 'There is less than they need among the sweetcorn.'],
    ]);
  });

  it('is what has to make way, and by when', () => {
    const kale = there({ noun: 'kale', until: '2027-07-20', soonest: '2027-05-10' });
    const [hurry] = advised(tomato, { at: place({ neighbours: [kale] }) });
    expect(hurry).toMatchObject({ id: 'hurry', level: 'caution' });
    expect(hurry?.title).toMatch(/^Clear the ground by \w{3} \d+ (May|Jun)$/);
    expect(hurry?.detail).toBe(
      'That is sooner than planned for the kale, but the outdoor tomatoes need it then.',
    );
  });

  it('is that young plants wait for the ground, wherever they are', () => {
    const at = place({ neighbours: [there({ noun: 'peas', until: '2027-07-31' })] });
    const [pots, seedbed] = leek.methods.map((method) => advised(leek, { at, wish: { method } }));
    expect(pots).toMatchObject([
      {
        id: 'hold',
        level: 'tip',
        title: 'They wait about 3 weeks',
        detail:
          'They are ready before the ground is free. Move them to bigger pots if they fill the ones they are in.',
      },
    ]);
    expect(seedbed).toMatchObject([
      { id: 'hold', detail: expect.stringContaining('Thin them in the seedbed') },
    ]);
  });

  it('is that a chosen day is out of season', () => {
    const late = advised(leek, { wish: { start: day('2027-08-20') } });
    expect(late.map((a) => a.id)).toContain('season');
    expect(late.find((a) => a.id === 'season')?.title).toBe('That is late to start');
    const early = advised(firstEarlyPotato, { wish: { start: day('2027-01-20') } });
    expect(early.find((a) => a.id === 'season')).toMatchObject({
      title: 'That is early to start',
      detail: 'The next good chance is to plant from late Mar.',
    });
    expect(advised(firstEarlyPotato, { wish: { start: day('2027-03-20') } })).toEqual([]);
    // Before the turn of the year it is early for the next season, not late for the last.
    const december = place({ today: '2026-12-24' });
    const seedlings = advised(leek, { at: december, wish: { start: day('2026-12-28') } });
    expect(seedlings).toMatchObject([
      {
        title: 'That is early to start',
        detail: 'The next good chance is to sow indoors from mid Feb.',
      },
    ]);
  });

  it('is that a way of growing is not for the variety, with or without a time', () => {
    const crop = builtInCatalogue.crop('broad-bean') as Crop;
    const autumn = crop.methods.find(({ id }) => id === 'autumn-direct-sow');
    const about = (id: string, wish: Partial<Wish>) => {
      const growing = { crop, variety: builtInCatalogue.variety('broad-bean', id) };
      expect(growing.variety).toBeDefined();
      const usual = usualWish(growing, place(), wish);
      const proposal = propose(growing, { ...usual, ...wish }, place());
      return adviceFor(proposal, aBed, place(), records()).map(({ title }) => title);
    };
    const caution = 'Not how Witkiem Manita is usually grown';
    const chosen = { method: autumn as CropMethod, isMethodChosen: true };
    expect(about('witkiem-manita', chosen)).toEqual([caution]);
    expect(about('witkiem-manita', { start: day('2027-11-05') })).toEqual([caution]);
    expect(about('witkiem-manita', {})).toEqual([]);
    expect(about('aquadulce-claudia', chosen)).toEqual([]);
  });

  it('puts the most serious first', () => {
    const plantings = [
      aRow(leek, {
        seasonYear: 2026,
        plan: {},
        actual: { plantOut: '2026-06-01', clear: '2026-12-20' },
      }),
    ];
    const at = place({ neighbours: [there()] });
    const problemLogs = [testProblemLog('2026-08-01', 'onion-white-rot', { bedId: 'bed' })];
    const on = records({ plantings, problemLogs, problems: problemById });
    const found = advised(leek, { at, on });
    expect(found.map((a) => a.level)).toEqual(['avoid', 'caution']);
    expect(found[0]?.title).toBe('Disease in the soil');
  });
});

describe('a crop whose family had a small patch of the bed', () => {
  // The form puts the first crop of a bed at this end, and the next one as well.
  const region = { type: 'rect', x: 0, y: 0, w: 40, h: 120 } as const;
  const bed = testBed('bed');
  const on = {
    ...records({
      plantings: [
        aRow(libraryCrop('parsley'), {
          region,
          seasonYear: 2026,
          actual: { plantOut: '2026-05-15', clear: '2026-10-01' },
        }),
      ],
    }),
    beds: [bed],
    crops: builtInCatalogue.crop,
  };
  const there = { ...place(), bed, records: on };
  const carrots = { crop: libraryCrop('carrot'), variety: undefined };
  const adviceOn = (own: Own) => {
    const proposal = proposalClear(carrots, own, there);
    const all = adviceFor(proposal, bed, there, on).filter(({ id }) => id === 'rotation');
    return { region: proposal.sowings[0]?.region, all };
  };

  it('begins at the other end, as the list of beds says that it can', () => {
    const { region: ground, all } = adviceOn({ amount: { share: 0.25 } });
    expect(ground).toEqual({ type: 'rect', x: 225, y: 0, w: 75, h: 120 });
    expect(all.map(({ level }) => level)).toEqual(['tip']);
  });

  it('stays where somebody puts it, and hears what was on that very ground', () => {
    const { region: ground, all } = adviceOn({ amount: { share: 0.25 }, near: { x: 0, y: 0 } });
    expect(ground).toMatchObject({ x: 0 });
    expect(all).toMatchObject([
      { level: 'caution', detail: expect.stringContaining('The carrot family last grew here') },
    ]);
  });
});
