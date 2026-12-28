import { describe, expect, it } from 'vitest';
import { builtInCatalogue } from '../../data/crops';
import { addDays, daysBetween } from '../dates';
import type { Crop, CropMethod, Planting, Task, Variety, WeatherDay } from '../types';
import {
  asPlanned,
  cropCount,
  cropNoun,
  editWindow,
  expectationOf,
  isAskingIf,
  logStage,
  methodOf,
  nextPlan,
  planFrom,
  reflow,
  STAGES,
  stageWords,
  tasksForPlanting,
  tasksForTree,
  titleOf,
  treeSeason,
} from '.';
import { transplantAgeDays } from './crop';
import { lastPickedOf, nextOccurrence, seasonAhead, type TaskContext } from './tasks';
import {
  aCrop,
  aDay,
  aPlanting,
  apple,
  firstEarlyPotato,
  frost,
  garlic,
  leek,
  lettuce,
  parsnip,
  phacelia,
  rhubarb,
  runnerBean,
  sproutingBroccoli,
  strawberry,
  tomato,
} from './test-crops';

/** Five days behind and a week ahead at one soil temperature. */
const soilAt = (today: string, c: number, over: Partial<WeatherDay> = {}) =>
  Array.from({ length: 13 }, (_, i) => {
    const date = addDays(today, i - 5);
    return aDay(date, {
      soilTemp6cmC: c,
      kind: i > 5 ? 'forecast' : 'observed',
      ...(i > 5 ? over : {}),
    });
  });
const summary = (tasks: ReturnType<typeof tasksForPlanting>) =>
  tasks.map((t) => [t.kind, t.title, t.window.from]);

describe('holding a crop up', () => {
  const crop = (id: string) => builtInCatalogue.crop(id) as Crop;
  const jobs = (
    id: string,
    methodId: Planting['methodId'],
    over: Partial<Planting> = {},
    ctx: Partial<TaskContext> = {},
  ) =>
    tasksForPlanting(aPlanting(crop(id), { methodId, ...over }), {
      crop: crop(id),
      frost,
      today: '2027-05-01',
      ...ctx,
    });
  const upFrom = (...asked: Parameters<typeof jobs>) =>
    jobs(...asked)
      .filter(({ key }) => key.includes(':support:'))
      .map(({ title, window }) => [title, window.from]);
  /** Sown outdoors on a day, with all that follows from that. */
  const onDay = (day: string, id = 'runner-bean') => {
    const method = methodOf(crop(id), 'direct-sow');
    return { plan: planFrom({ crop: crop(id), method }, { from: day, to: day }, frost) };
  };

  it('is a job of the week before what climbs goes in, and comes down with it', () => {
    const inMay = onDay('2027-05-20');
    expect(upFrom('runner-bean', 'direct-sow', inMay)).toEqual([
      ['Put up a double row of canes', '2027-05-13'],
    ]);
    const wigwam = { ...inMay, support: 'wigwam' as const };
    expect(upFrom('runner-bean', 'direct-sow', wigwam)).toEqual([
      ['Put up a wigwam', '2027-05-13'],
    ]);
    const clears = (over: Partial<Planting>) =>
      jobs('runner-bean', 'direct-sow', { ...inMay, ...over }).find((t) => t.kind === 'clear')
        ?.title;
    expect(clears({ support: 'net' })).toBe('Clear the runner beans and take down the net');
    // What stands there anyway stays, and a cane for each goes out with its plant.
    expect(clears({ support: 'existing' })).toBe('Clear the runner beans');
    expect(clears({ support: 'canes' })).toBe('Clear the runner beans');
  });

  it('is a cane on the day that a plant goes in, so that it harms no roots later', () => {
    const out = { plan: { plantOut: { from: '2027-06-05', to: '2027-06-05' } } };
    expect(upFrom('tomato', 'indoor-sow', out)).toEqual([['Put in a cane for each', '2027-06-05']]);
    // A bush tomato stands by itself.
    const bush = crop('tomato').varieties.find(({ id }) => id === 'gold-nugget');
    expect(upFrom('tomato', 'indoor-sow', out, { variety: bush })).toEqual([]);
  });

  it('is when the file of the crop says so, for what only leans', () => {
    const inMarch = onDay('2027-03-10', 'broad-bean');
    const [[title, from] = []] = upFrom('broad-bean', 'direct-sow', inMarch, {
      today: '2027-03-01',
    });
    expect(title).toBe('Put stakes and string round them');
    expect(from && from > '2027-04-15' && from < '2027-06-10').toBe(true);
  });

  it('is no job where there is nothing to put up', () => {
    for (const support of ['none', 'existing'] as const) {
      expect(upFrom('runner-bean', 'direct-sow', { ...onDay('2027-05-20'), support })).toEqual([]);
    }
    expect(upFrom('leek', 'indoor-sow')).toEqual([]);
  });

  it('is a yearly one for what comes up again each year', () => {
    const years = { methodId: 'crowns' as const, plan: {}, actual: { plantOut: '2023-04-10' } };
    const titles = (support?: Planting['support']) =>
      jobs('asparagus', 'crowns', { ...years, ...(support && { support }) }).map((t) => t.title);
    expect(titles()).toContain('Hold up the ferns');
    expect(titles().filter((title) => title.startsWith('Put stakes'))).toEqual([]);
    expect(titles('none')).not.toContain('Hold up the ferns');
  });

  it('waits with the crop, and is off the list two weeks after that has gone in', () => {
    const upOn = (today: string, actual: Planting['actual'] = {}) =>
      upFrom('runner-bean', 'direct-sow', { ...onDay('2027-05-20'), actual }, { today });
    const [[, late] = []] = upOn('2027-06-05');
    expect(late && late > '2027-05-20').toBe(true);
    const sown = { sowDirect: '2027-05-20' };
    expect(upOn('2027-06-02', sown)).toEqual([['Put up a double row of canes', '2027-05-13']]);
    expect(upOn('2027-06-05', sown)).toEqual([]);
  });
});

describe('jobs for a planting', () => {
  it('hands out windows of its own, which a caller may change', () => {
    const planted = { plantOut: '2027-06-10' };
    const netTwice: Crop = {
      ...leek,
      protection: [{ type: 'mesh', why: 'Rust', fromStage: 'firstHarvest' }, ...leek.protection],
    };
    const cases: [string, Crop, Planting['actual'], string][] = [
      ['Plant out the outdoor tomatoes', tomato, { sowIndoors: '2027-03-20' }, '2027-05-20'],
      ['Cover the leeks with insect mesh', leek, planted, '2027-06-20'],
      ['Cover the leeks with insect mesh', netTwice, planted, '2027-06-20'],
      [
        'Lift the last of the leeks',
        leek,
        { ...planted, firstHarvest: '2027-12-01' },
        '2028-04-20',
      ],
    ];
    for (const [title, crop, actual, today] of cases) {
      const planting = aPlanting(crop, { actual });
      const ctx = { crop, frost, today };
      const kept = structuredClone(expectationOf(planting, ctx).stages);
      const tasks = tasksForPlanting(planting, ctx);
      expect(tasks.map((t) => t.title)).toContain(title);
      const all = [
        ...tasks.map((t) => t.window),
        ...Object.values(reflow(planting, ctx)),
        ...Object.values(asPlanned(planting, ctx)),
      ];
      for (const window of all) window.from = window.to = '1999-01-01';
      expect(expectationOf(planting, ctx).stages, title).toEqual(kept);
    }
  });

  it('lists the whole chain for a tomato, in order', () => {
    const tasks = tasksForPlanting(aPlanting(tomato), {
      crop: tomato,
      frost,
      today: '2027-01-05',
    });
    expect(summary(tasks)).toEqual([
      ['sow-indoors', 'Sow outdoor tomatoes indoors', '2027-03-20'],
      ['prick-out', 'Prick out the outdoor tomatoes', '2027-04-03'],
      ['harden-off', 'Start hardening off the outdoor tomatoes', '2027-05-08'],
      ['plant-out', 'Plant out the outdoor tomatoes', '2027-05-22'],
      ['care', 'Stake the tomatoes', '2027-05-22'],
      ['harvest', 'Pick outdoor tomatoes', '2027-07-21'],
      ['clear', 'Clear the outdoor tomatoes', '2027-10-15'],
    ]);
    expect(tasks[0]).toMatchObject({
      key: 'p1:sowIndoors',
      plantingId: 'p1',
      bedId: 'bed',
      action: { stage: 'sowIndoors' },
      reasons: [{ kind: 'season', note: 'Best done 20 Mar to 3 Apr here' }],
    });
    expect(new Set(tasks.map((t) => t.key)).size).toBe(tasks.length);
  });

  it('keeps the date a job was due, so that it shows as overdue', () => {
    const planting = aPlanting(tomato);
    const [first] = tasksForPlanting(planting, { crop: tomato, frost, today: '2027-04-10' });
    expect(first?.window.to).toBe('2027-04-03');
  });

  it('says why later jobs have moved', () => {
    const planting = aPlanting(tomato, { actual: { sowIndoors: '2027-04-13' } });
    const tasks = tasksForPlanting(planting, { crop: tomato, frost, today: '2027-04-20' });
    const out = tasks.find((t) => t.kind === 'plant-out');
    expect(out?.window.from).toBe('2027-06-08');
    expect(out?.reasons).toContainEqual({ kind: 'drift', days: 10, plantingId: 'p1' });
  });

  it('calls a job early only when it comes before the days planned for it', () => {
    const [method] = phacelia.methods as [CropMethod];
    const plan = nextPlan({ crop: phacelia, method }, frost, '2027-03-01');
    const driftOf = (sowDirect: string) => {
      const planting = aPlanting(phacelia, { plan, actual: { sowDirect } });
      const tasks = tasksForPlanting(planting, { crop: phacelia, frost, today: sowDirect });
      const cut = tasks.find((t) => t.kind === 'clear');
      return cut?.reasons.filter((r) => r.kind === 'drift');
    };
    const { from = '', to = '' } = plan.sowDirect ?? {};
    expect([from, to].map(driftOf)).toEqual([[], []]);
    expect(driftOf(addDays(from, -10))).toEqual([{ kind: 'drift', days: -10, plantingId: 'p1' }]);
  });

  it('cuts down a green manure and leaves it on the bed, because the plot is not dug', () => {
    const [method] = phacelia.methods as [CropMethod];
    const plan = nextPlan({ crop: phacelia, method }, frost, '2027-04-10');
    const planting = aPlanting(phacelia, { plan, actual: { sowDirect: '2027-04-10' } });
    const ctx = { crop: phacelia, frost, today: '2027-06-12' };
    expect(tasksForPlanting(planting, ctx)).toMatchObject([
      {
        kind: 'clear',
        title: 'Cut down the phacelia',
        reasons: [
          {
            kind: 'text',
            text: 'Leave it on the bed under cardboard for six to eight weeks before you plant',
          },
        ],
      },
    ]);
  });

  it('has nothing to say about a crop that is over, failed or never happened', () => {
    const over = aPlanting(garlic, { actual: { plantOut: '2026-10-20', clear: '2027-07-01' } });
    const ctx = { crop: garlic, frost, today: '2027-07-10' };
    expect(tasksForPlanting(over, ctx)).toEqual([]);
    expect(tasksForPlanting({ ...over, actual: {}, failed: true }, ctx)).toEqual([]);
  });

  it('asks whether a crop went in once its time is over, for half a year', () => {
    const on = (today: string, over: Partial<Planting> = {}) =>
      tasksForPlanting(aPlanting(parsnip, over), { crop: parsnip, frost, today });
    const [question, ...others] = on('2027-09-01');
    expect(others).toEqual([]);
    expect(question).toMatchObject({
      key: 'p1:missed',
      title: 'Did you sow parsnips?',
      action: { stage: 'sowDirect' },
    });
    expect(isAskingIf(question as Task)).toBe(true);
    expect(on('2028-02-01')).toEqual([]);
    expect(on('2027-09-01', { failed: true })).toEqual([]);
  });

  it('says until when a start is worth while, always before it asks whether it was done', () => {
    // Raised crops have to be sown long before they could still be planted.
    for (const [cropId, methodId] of [
      ['tomato', 'indoor-sow'],
      ['pea', 'indoor-sow'],
      ['parsnip', 'direct-sow'],
      ['kale', 'direct-sow'],
      ['garlic', 'autumn-sets'],
      ['leek', 'plants'],
    ] as const) {
      const crop = builtInCatalogue.crop(cropId) as Crop;
      const plan = nextPlan({ crop, method: methodOf(crop, methodId) }, frost, '2027-01-05');
      const on = (today: string) =>
        tasksForPlanting(aPlanting(crop, { methodId, plan }), { crop, frost, today });
      const start = on('2027-01-05').find(({ lastChance }) => lastChance);
      const last = start?.lastChance ?? '';
      expect(last >= (start?.window.to ?? ''), cropId).toBe(true);
      expect(on(last).some(isAskingIf), cropId).toBe(false);
      expect(on(addDays(last, 22)).some(isAskingIf), cropId).toBe(true);
    }
  });

  it('gives no last chance to a crop that is in', () => {
    const inGround = aPlanting(parsnip, { actual: { sowDirect: '2027-04-10' } });
    const rest = tasksForPlanting(inGround, { crop: parsnip, frost, today: '2027-05-10' });
    expect(rest.length).toBeGreaterThan(0);
    expect(rest.filter(({ lastChance }) => lastChance)).toEqual([]);
  });

  it('numbers repeat sowings', () => {
    const third = aPlanting(parsnip, { successionIndex: 2 });
    const [sow] = tasksForPlanting(third, { crop: parsnip, frost, today: '2027-01-05' });
    expect(sow?.title).toBe('Sow parsnips, sowing 3');
  });

  it('puts jobs before planting where they belong', () => {
    const tasks = tasksForPlanting(aPlanting(firstEarlyPotato), {
      crop: firstEarlyPotato,
      frost,
      today: '2027-01-05',
    });
    expect(summary(tasks)).toEqual([
      ['care', 'Chit the seed potatoes', '2027-02-20'],
      ['plant-out', 'Plant first early potatoes', '2027-03-27'],
      ['care', 'Earth up the potatoes', '2027-05-01'],
      ['harvest', 'Lift first early potatoes', '2027-06-19'],
    ]);
  });

  it('drops a care job that nobody ticked off once it is long past', () => {
    const planting = aPlanting(firstEarlyPotato, { actual: { plantOut: '2027-03-28' } });
    const kinds = (today: string) =>
      tasksForPlanting(planting, { crop: firstEarlyPotato, frost, today }).map((t) => t.kind);
    expect(kinds('2027-05-10')).toContain('care');
    expect(kinds('2027-06-10')).not.toContain('care');
  });

  it('keeps repeated jobs apart, so that ticking one off leaves the others', () => {
    const [chit, earthUp] = firstEarlyPotato.care as [
      (typeof firstEarlyPotato.care)[number],
      (typeof firstEarlyPotato.care)[number],
    ];
    const crop = { ...firstEarlyPotato, care: [chit, earthUp, { ...earthUp, offsetDays: 56 }] };
    const tasks = tasksForPlanting(aPlanting(crop), { crop, frost, today: '2027-01-05' });
    expect(
      tasks.filter((t) => t.title === earthUp.name).map((t) => [t.key, t.window.from]),
    ).toEqual([
      ['p1:care:earth-up-the-potatoes', '2027-05-01'],
      ['p1:care:earth-up-the-potatoes-2', '2027-05-22'],
    ]);
  });

  it('keeps thinning on the list for longer, until there is something to pick', () => {
    const care = [
      { name: 'Thin the seedlings', afterStage: 'sowDirect' as const, offsetDays: 21 },
      { name: 'Weed the rows', afterStage: 'sowDirect' as const, offsetDays: 21 },
    ];
    const crop = { ...lettuce, care };
    const planting = aPlanting(crop, {
      methodId: 'direct-sow',
      actual: { sowDirect: '2027-04-01' },
    });
    const jobs = (today: string) =>
      tasksForPlanting(planting, { crop, frost, today })
        .filter((t) => t.kind === 'care')
        .map((t) => t.title);
    // Both are for 22 April to 2 May.
    expect(jobs('2027-05-16')).toEqual(['Thin the seedlings', 'Weed the rows']);
    expect(jobs('2027-05-17')).toEqual(['Thin the seedlings']);
    const ready = expectationOf(planting, { crop, frost, today: '2027-05-17' }).get('firstHarvest');
    const end = [ready?.expected.from ?? '', '2027-05-30'].sort()[0] as string;
    expect(jobs(end)).toEqual(['Thin the seedlings']);
    expect(jobs(addDays(end, 1))).toEqual([]);
  });

  it('has nothing to thin in a seedbed once the plants have been moved', () => {
    const care = [{ name: 'Thin the seedbed', afterStage: 'sowDirect' as const, offsetDays: 25 }];
    const methods = leek.methods.map((m) => ({ ...m, id: 'direct-sow' as const }));
    const crop = { ...leek, care, methods };
    const jobs = (plantOut?: string) =>
      tasksForPlanting(
        aPlanting(crop, {
          methodId: 'direct-sow',
          actual: { sowDirect: '2027-05-01', ...(plantOut && { plantOut }) },
        }),
        { crop, frost, today: '2027-06-01' },
      ).filter((t) => t.kind === 'care').length;
    expect(jobs()).toBe(1);
    expect(jobs('2027-05-30')).toBe(0);
  });

  it('counts a job for grown plants from later on when they were sown where they grow', () => {
    const care = [
      { name: 'Pinch out', afterStage: 'plantOut' as const, offsetDays: 14 },
      { name: 'Water in', afterStage: 'plantOut' as const, offsetDays: 0 },
    ];
    const crop = { ...lettuce, care };
    const daysAfter = (methodId: 'direct-sow' | 'indoor-sow', stage: 'sowDirect' | 'plantOut') => {
      const planting = aPlanting(crop, { methodId });
      const ctx = { crop, frost, today: '2027-01-05' };
      const start = expectationOf(planting, ctx).get(stage)?.expected.from ?? '';
      return tasksForPlanting(planting, ctx)
        .filter((t) => t.kind === 'care')
        .map((t) => [t.title, daysBetween(start, t.window.from)]);
    };
    expect(daysAfter('indoor-sow', 'plantOut')).toEqual([
      ['Water in', 0],
      ['Pinch out', 14],
    ]);
    expect(daysAfter('direct-sow', 'sowDirect')).toEqual([
      ['Water in', 0],
      ['Pinch out', 14 + transplantAgeDays(crop)],
    ]);
  });

  it('leaves out jobs that are for another way of growing', () => {
    const care = [
      { name: 'Thin the lettuces', afterStage: 'sowDirect' as const, offsetDays: 21 },
      { name: 'Water them in', afterStage: 'plantOut' as const, offsetDays: 0 },
      { name: 'Stop feeding', afterStage: 'firstHarvest' as const, offsetDays: -14 },
    ];
    const crop = { ...lettuce, care };
    const names = (methodId: 'direct-sow' | 'indoor-sow') =>
      tasksForPlanting(aPlanting(crop, { methodId }), { crop, frost, today: '2027-01-05' })
        .filter((t) => t.kind === 'care')
        .map((t) => t.title);
    expect(names('direct-sow').sort()).toEqual([
      'Stop feeding',
      'Thin the lettuces',
      'Water them in',
    ]);
    expect(names('indoor-sow').sort()).toEqual(['Stop feeding', 'Water them in']);
  });

  it('warns when frost will probably come before the crop does', () => {
    const planting = aPlanting(runnerBean, { actual: { sowDirect: '2027-08-10' } });
    const task = tasksForPlanting(planting, { crop: runnerBean, frost, today: '2027-08-11' }).find(
      (t) => t.kind === 'harvest',
    );
    expect(task?.reasons[0]).toEqual({
      kind: 'text',
      text: 'Frost is likely before there is anything to pick',
    });
  });

  it('says so when plants go out that nobody logged as hardening off', () => {
    const planting = aPlanting(tomato, { actual: { sowIndoors: '2027-03-25' } });
    const said = (today: string) =>
      tasksForPlanting(planting, { crop: tomato, frost, today })
        .find((t) => t.kind === 'plant-out')
        ?.reasons.some((r) => r.kind === 'text' && /hardening off/.test(r.text));
    expect(said('2027-04-20')).toBe(false);
    expect(said('2027-05-24')).toBe(true);
  });

  it('asks once for a cover, with everything it is for', () => {
    const crop = {
      ...leek,
      protection: [
        { type: 'mesh' as const, why: 'Keeps leaf miner off' },
        { type: 'mesh' as const, why: 'Keeps leek moth off', fromStage: 'hardenOff' as const },
      ],
    };
    const planting = aPlanting(crop, {
      actual: { hardenOff: '2027-05-22', plantOut: '2027-06-01' },
    });
    const covers = tasksForPlanting(planting, { crop, frost, today: '2027-06-01' }).filter(
      (t) => t.kind === 'protect',
    );
    expect(covers).toHaveLength(1);
    expect(covers[0]?.reasons).toHaveLength(2);
    expect(covers[0]?.window.from).toBe('2027-05-22'); // from the earlier of the two
  });

  it('asks for mesh over leeks once they are in, unless the bed has it', () => {
    const protect = (actual: Planting['actual'], cover: 'open' | 'mesh' = 'open') =>
      tasksForPlanting(aPlanting(leek, { actual }), {
        crop: leek,
        frost,
        today: '2027-06-02',
        bed: { cover },
      }).find((t) => t.kind === 'protect');
    expect(protect({ plantOut: '2027-06-01' })).toMatchObject({
      title: 'Cover the leeks with insect mesh',
      window: { from: '2027-06-01' },
    });
    expect(protect({ plantOut: '2027-06-01' }, 'mesh')).toBeUndefined();
    expect(protect({ sowIndoors: '2027-03-01' })).toBeUndefined();
  });

  it('says what to bring along to cover them with', () => {
    const reasons = (stage: string, cover: 'open' | 'mesh' = 'open') =>
      tasksForPlanting(aPlanting(leek), {
        crop: leek,
        frost,
        today: '2027-01-05',
        bed: { cover },
      }).find((t) => t.key === `p1:${stage}`)?.reasons;
    const mesh = { kind: 'text', text: 'Have insect mesh ready to cover them' };
    expect(reasons('plantOut')).toContainEqual(mesh);
    expect(reasons('plantOut', 'mesh')).not.toContainEqual(mesh);
    expect(reasons('sowIndoors')).not.toContainEqual(mesh);
  });
});

describe('waiting for the weather', () => {
  const sowing = aPlanting(parsnip);

  it('waits while the soil is cold, and says how cold', () => {
    const today = '2027-03-10';
    const [task] = tasksForPlanting(sowing, {
      crop: parsnip,
      frost,
      today,
      weather: soilAt(today, 4.6),
    });
    expect(task).toMatchObject({
      key: 'p1:sowDirect:wait',
      kind: 'wait',
      title: 'Wait to sow parsnips',
      reasons: [
        { kind: 'soil-temp', c: 4.6, needC: 7 },
        { kind: 'text', text: 'The next few days look no better' },
      ],
      action: { stage: 'sowDirect' },
    });
  });

  it('goes by the temperature as it is shown', () => {
    const today = '2027-03-30';
    const kindAt = (c: number) =>
      tasksForPlanting(sowing, { crop: parsnip, frost, today, weather: soilAt(today, c) })[0]?.kind;
    expect(kindAt(6.96)).toBe('sow-direct'); // 7.0 °C
    expect(kindAt(6.94)).toBe('wait'); // 6.9 °C
  });

  it('goes ahead when the soil is warm, and gives that as a reason', () => {
    const today = '2027-03-30';
    const [task] = tasksForPlanting(sowing, {
      crop: parsnip,
      frost,
      today,
      weather: soilAt(today, 9),
    });
    expect(task).toMatchObject({ key: 'p1:sowDirect', kind: 'sow-direct' });
    expect(task?.reasons[0]).toEqual({ kind: 'soil-temp', c: 9, needC: 7 });
  });

  it('waits when the warmth is about to end', () => {
    const today = '2027-03-30';
    const jobWhen = (ahead: number) => {
      const weather = soilAt(today, 8, { soilTemp6cmC: ahead });
      return tasksForPlanting(sowing, { crop: parsnip, frost, today, weather })[0];
    };
    expect(jobWhen(4)).toMatchObject({
      kind: 'wait',
      reasons: [
        { kind: 'text', text: 'Soil is 8 °C now, but will drop to about 4 °C this week' },
        { kind: 'text', text: 'The next few days look no better' },
      ],
    });
    expect(jobWhen(6)?.kind).toBe('sow-direct'); // seed sits out a cool morning or two
  });

  it('does not judge the soil under a cloche by the soil in the open', () => {
    const today = '2027-03-10';
    const ctx = { crop: parsnip, frost, today, weather: soilAt(today, 4.6) };
    const kindUnder = (cover: 'fleece' | 'cloche') =>
      tasksForPlanting(sowing, { ...ctx, bed: { cover } })[0]?.kind;
    expect(kindUnder('fleece')).toBe('wait');
    expect(kindUnder('cloche')).toBe('sow-direct');
  });

  it('does not hold back a job that is not due yet, or when there is no weather', () => {
    const [early] = tasksForPlanting(sowing, {
      crop: parsnip,
      frost,
      today: '2027-02-01',
      weather: soilAt('2027-02-01', 3),
    });
    expect(early?.kind).toBe('sow-direct');
    const [offline] = tasksForPlanting(sowing, { crop: parsnip, frost, today: '2027-03-10' });
    expect(offline?.kind).toBe('sow-direct');
  });

  describe('with tomatoes ready to go out', () => {
    const today = '2027-05-24';
    const planting = aPlanting(tomato, {
      actual: { sowIndoors: '2027-03-25', prickOut: '2027-04-12', hardenOff: '2027-05-09' },
    });
    const fromFriday = {
      kind: 'text',
      text: 'It should be warm enough from about Fri 28 May',
    };
    /** One cold night, in three days' time unless said otherwise. */
    const jobWith = (night: Partial<WeatherDay>, over: Partial<TaskContext> = {}, inDays = 3) => {
      const weather = soilAt(today, 13);
      weather[5 + inDays] = aDay(addDays(today, inDays), { soilTemp6cmC: 13, ...night });
      const ctx = { crop: tomato, frost, today, weather, ...over };
      return tasksForPlanting(planting, ctx).find((t) => t.action && 'stage' in t.action);
    };

    it('keeps them in while a frost is forecast', () => {
      expect(jobWith({ tMinC: 1.2 })).toMatchObject({
        kind: 'wait',
        title: 'Wait to plant out the outdoor tomatoes',
        reasons: [{ kind: 'frost-risk', date: '2027-05-27', tMinC: 1.2 }, fromFriday],
      });
      expect(jobWith({ tMinC: 6 })?.kind).toBe('plant-out');
    });

    it('trusts a cover to keep a light frost off, but not a hard one', () => {
      const bed = { cover: 'fleece' as const };
      expect(jobWith({ tMinC: 1.2 }, { bed })?.kind).toBe('plant-out');
      expect(jobWith({ tMinC: -1 }, { bed })?.kind).toBe('wait');
    });

    it('watches for frost on the ground after a clear, still night', () => {
      const night = { minC: 3.5, cloudPct: 10, windKmh: 3 };
      expect(jobWith({ tMinC: 3.5, night })?.kind).toBe('wait');
      expect(jobWith({ tMinC: 3.5, night: { ...night, cloudPct: 90 } })?.kind).toBe('plant-out');
    });

    it('takes a frost pocket to be colder than the forecast', () => {
      const frostSettings = { microclimate: 'frost-pocket' as const };
      expect(jobWith({ tMinC: 3.5 })?.kind).toBe('plant-out');
      expect(jobWith({ tMinC: 3.5 }, { frostSettings })).toMatchObject({
        kind: 'wait',
        reasons: [{ kind: 'frost-risk', tMinC: 1.5 }, fromFriday],
      });
    });

    it('counts the night in progress until the morning', () => {
      expect(jobWith({ tMinC: 0 }, { hour: 1 }, 0)?.kind).toBe('wait');
      expect(jobWith({ tMinC: 0 }, { hour: 11 }, 0)?.kind).toBe('plant-out');
    });
  });

  it('lets a half-hardy crop go out unless the air itself will freeze', () => {
    const today = '2027-05-18';
    const crop = aCrop({ ...lettuce, hardiness: 'half-hardy' });
    const planting = aPlanting(crop, {
      methodId: 'indoor-sow',
      actual: { sowIndoors: '2027-04-10', hardenOff: '2027-05-08' },
    });
    const kindAt = (tMinC: number) => {
      const weather = [aDay(addDays(today, 2), { tMinC })];
      const tasks = tasksForPlanting(planting, { crop, frost, today, weather });
      return tasks.find((t) => t.action && 'stage' in t.action)?.kind;
    };
    expect(kindAt(1)).toBe('plant-out');
    expect(kindAt(-1)).toBe('wait');
  });
});

describe('harvest jobs', () => {
  const beans = aPlanting(runnerBean, {
    actual: { sowDirect: '2027-05-20', firstHarvest: '2027-08-10' },
  });
  const pick = (today: string, lastPicked?: string) =>
    tasksForPlanting(beans, { crop: runnerBean, frost, today, lastPicked }).find(
      (t) => t.kind === 'harvest',
    );

  it('comes round again every few days while the crop lasts', () => {
    expect(pick('2027-08-11')?.window.from).toBe('2027-08-13');
    expect(pick('2027-08-11')?.action).toBeUndefined();
    expect(pick('2027-08-20')?.window.from).toBe('2027-08-19');
    expect(pick('2027-08-20', '2027-08-19')?.window.from).toBe('2027-08-22');
    expect(pick('2027-12-01')).toBeUndefined();
  });

  it('is the same job until something is picked, so that “not ready yet” lasts', () => {
    const keys = ['2027-08-11', '2027-08-14', '2027-08-20'].map((today) => pick(today)?.key);
    expect(new Set(keys)).toEqual(new Set(['p1:pick:2027-08-10']));
    const next = pick('2027-08-20', '2027-08-19');
    expect(next?.key).toBe('p1:pick:2027-08-19');
    expect(next && lastPickedOf(next)).toBe('2027-08-19');
    expect(lastPickedOf({ key: 'p1:firstHarvest' })).toBeUndefined();
  });

  it('asks whether the last of a lifted crop is out once its season is over', () => {
    const logged = aPlanting(leek, {
      plan: nextPlan({ crop: leek, method: leek.methods[0] as CropMethod }, frost, '2027-01-01'),
      actual: { sowIndoors: '2027-03-01', plantOut: '2027-06-01', firstHarvest: '2027-10-20' },
    });
    const at = (today: string, planting = logged) =>
      tasksForPlanting(planting, { crop: leek, frost, today, lastPicked: '2028-01-20' });
    const [task, ...rest] = at('2028-05-01');
    expect(rest).toEqual([]);
    expect(task).toMatchObject({
      key: 'p1:lastHarvest',
      title: 'Lift the last of the leeks',
      action: { stage: 'lastHarvest' },
    });
    expect((task?.window.to ?? '') < '2028-05-01').toBe(true);
    const actual = {
      ...logged.actual,
      ...logStage(logged, 'lastHarvest', '2028-05-01', leek).actual,
    };
    expect(at('2028-05-02', { ...logged, actual })).toEqual([]);
  });

  it('asks the same of one that nobody logged lifting', () => {
    const plan = nextPlan(
      { crop: leek, method: leek.methods[0] as CropMethod },
      frost,
      '2027-01-01',
    );
    const actual = { sowIndoors: '2027-03-01', plantOut: '2027-06-01' };
    const harvest = (today: string) =>
      tasksForPlanting(aPlanting(leek, { plan, actual }), { crop: leek, frost, today }).find(
        (t) => t.kind === 'harvest',
      );
    expect(harvest('2027-12-01')).toMatchObject({
      title: 'Lift leeks',
      action: { stage: 'firstHarvest' },
    });
    const late = harvest('2028-05-20');
    expect(late).toMatchObject({
      key: 'p1:over',
      title: 'What became of the leeks?',
      action: { stage: 'lastHarvest' },
    });
    expect((late?.window.to ?? '') < '2028-05-20').toBe(true);
  });

  it('does not ask for garlic to be lifted again once it is up', () => {
    const planting = aPlanting(garlic, {
      plan: nextPlan(
        { crop: garlic, method: garlic.methods[0] as CropMethod },
        frost,
        '2026-10-01',
      ),
      actual: { plantOut: '2026-10-20', firstHarvest: '2027-06-20' },
    });
    const tasks = tasksForPlanting(planting, { crop: garlic, frost, today: '2027-06-21' });
    const lifting = tasks.filter((t) => t.kind === 'harvest');
    expect(lifting.map((t) => [t.key, t.title, t.window.from])).toEqual([
      ['p1:lastHarvest', 'Lift the last of the garlic', '2027-06-20'],
    ]);
  });

  it('picks as often as the crop says', () => {
    const crop = { ...runnerBean, harvest: { ...runnerBean.harvest, pickEveryDays: 2 } };
    const [task] = tasksForPlanting(beans, { crop, frost, today: '2027-08-11' });
    expect(task?.window.from).toBe('2027-08-12');
    const kale = aCrop({
      ...leek,
      glyph: 'brassica',
      harvest: { style: 'stand', durationDays: 90 },
    });
    const planting = aPlanting(kale, {
      actual: { plantOut: '2027-06-01', firstHarvest: '2027-10-01' },
    });
    const next = tasksForPlanting(planting, { crop: kale, frost, today: '2027-10-02' });
    expect(next.find((t) => t.kind === 'harvest')?.window.from).toBe('2027-10-15');
  });

  it('leaves longer between lifting one lot of roots and the next', () => {
    const actual = { sowDirect: '2027-03-20', firstHarvest: '2027-10-01' };
    const [task] = tasksForPlanting(aPlanting(parsnip, { actual }), {
      crop: parsnip,
      frost,
      today: '2027-10-04',
    });
    expect(task).toMatchObject({ title: 'Lift parsnips', window: { from: '2027-10-15' } });
  });

  it.each([
    ['Lift', leek],
    ['Cut', { ...leek, glyph: 'salad' as const }],
    ['Cut', { ...leek, glyph: 'cucurbit' as const, harvest: { style: 'store', durationDays: 7 } }],
    [
      'Pick',
      { ...leek, glyph: 'cucurbit' as const, harvest: { style: 'pick-over', durationDays: 7 } },
    ],
    [
      'Pick',
      {
        ...leek,
        glyph: 'beet' as const,
        harvest: { style: 'cut-and-come-again', durationDays: 90 },
      },
    ],
  ] as const)('says %s for the way a crop is taken', (verb, over) => {
    const crop = aCrop({ ...over });
    const tasks = tasksForPlanting(aPlanting(crop), { crop, frost, today: '2027-01-05' });
    expect(tasks.find((t) => t.kind === 'harvest')?.title).toBe(`${verb} leeks`);
  });
});

describe('every year', () => {
  it('finds the open or next window, also over new year', () => {
    expect(nextOccurrence(['11-15', '02-28'], '2027-01-10')).toEqual({
      from: '2026-11-15',
      to: '2027-02-28',
    });
    expect(nextOccurrence(['11-15', '02-28'], '2027-03-10').from).toBe('2027-11-15');
    expect(nextOccurrence(['04-01', '07-15'], '2027-08-01').from).toBe('2028-04-01');
  });

  describe('the season in which a perennial is picked next', () => {
    const season = (
      today: string,
      actual: Planting['actual'] = {},
      { crop = rhubarb, variety }: Partial<TaskContext> = {},
    ) => {
      const ctx = { crop, variety, frost, today };
      const when = seasonAhead(expectationOf(aPlanting(crop, { plan: {}, actual }), ctx), ctx);
      return when && `${when.from} to ${when.to}`;
    };
    const next = '2027-04-01 to 2027-07-15';

    it('is this year’s while that is open, and otherwise the one to come', () => {
      expect(season('2026-12-23')).toBe(next);
      expect(season('2027-06-01')).toBe(next);
      expect(season('2027-07-15')).toBe(next);
      expect(season('2027-07-16')).toBe('2028-04-01 to 2028-07-15');
    });

    it('comes round every year, whether or not the first picking was noted', () => {
      expect(season('2026-12-23', { plantOut: '2023-11-15' })).toBe(next);
      const picked = { plantOut: '2023-11-15', firstHarvest: '2025-05-02' };
      expect(season('2026-12-23', picked)).toBe(next);
      expect(season('2027-06-01', picked)).toBe(next);
    });

    it('starts with the first picking, in the year that this is noted', () => {
      const picked = { plantOut: '2023-11-15', firstHarvest: '2027-04-20' };
      expect(season('2027-06-01', picked)).toBe('2027-04-20 to 2027-07-15');
      expect(season('2027-07-16', picked)).toBe('2028-04-01 to 2028-07-15');
    });

    it('is next year’s once the last of it is in', () => {
      const picked = { plantOut: '2023-11-15', firstHarvest: '2025-05-02' };
      const ended = { ...picked, lastHarvest: '2027-06-10' };
      expect(season('2027-06-10', ended)).toBe('2028-04-01 to 2028-07-15');
      expect(season('2028-04-01', ended)).toBe('2028-04-01 to 2028-07-15');
      // Looking back, it was still being picked.
      expect(season('2027-06-09', ended)).toBe(next);
      expect(season('2027-06-10', { ...picked, lastHarvest: '2026-06-20' })).toBe(next);
    });

    it('is only for as long as the plants are to stay', () => {
      const until = (from: string, today: string) => {
        const ctx = { crop: rhubarb, frost, today };
        const planting = aPlanting(rhubarb, { plan: {}, actual: { plantOut: '2023-11-15' } });
        const clear = { from, to: addDays(from, 14) };
        const moved = { ...planting, ...editWindow(planting, 'clear', clear, ctx) };
        const when = seasonAhead(expectationOf(moved, ctx), ctx);
        return when && `${when.from} to ${when.to}`;
      };
      expect(until('2027-06-10', '2026-12-23')).toBe('2027-04-01 to 2027-06-09');
      expect(until('2027-10-01', '2026-12-23')).toBe(next);
      // Gone before it begins, on the day it begins, or already overdue.
      expect(until('2027-03-01', '2026-12-23')).toBeNull();
      expect(until('2027-04-01', '2026-12-23')).toBeNull();
      expect(until('2027-05-01', '2027-05-20')).toBeNull();
    });

    it('waits until new plants have settled in', () => {
      // A crown is left alone in its first spring.
      const planted = { plantOut: '2026-11-15' };
      expect(season('2027-03-01', planted)).toBe('2028-04-01 to 2028-07-15');
      // A herb can be cut in its first year, once it has grown.
      const herb = {
        ...rhubarb,
        perennial: { ...rhubarb.perennial, yearsToFirstHarvest: 0, yearlyCare: [] },
      } as Crop;
      const settling = season('2027-04-10', { plantOut: '2027-04-10' }, { crop: herb });
      expect(settling).toBe('2027-06-09 to 2027-07-15');
    });

    it('is the first to come of several, and the variety’s own', () => {
      const twice = {
        ...rhubarb.perennial,
        harvestWindows: [
          ['09-01', '10-15'],
          ['04-01', '05-15'],
        ],
      };
      const crop = { ...rhubarb, perennial: twice } as Crop;
      expect(season('2027-03-01', {}, { crop })).toBe('2027-04-01 to 2027-05-15');
      expect(season('2027-06-01', {}, { crop })).toBe('2027-09-01 to 2027-10-15');
      const variety = { id: 'early', name: 'Early', harvestDates: ['02-01', '05-31'] } as Variety;
      expect(season('2026-12-23', {}, { variety })).toBe('2027-02-01 to 2027-05-31');
    });

    it('is nothing for a crop that is sown every year, even with a season of its own', () => {
      const variety = { id: 'late', name: 'Late', harvestDates: ['11-01', '02-28'] } as Variety;
      expect(season('2027-06-01', { plantOut: '2027-05-20' }, { crop: leek, variety })).toBeNull();
    });
  });

  it('looks after established rhubarb', () => {
    const old = aPlanting(rhubarb, { plan: {} });
    const tasks = tasksForPlanting(old, { crop: rhubarb, frost, today: '2026-12-23' });
    expect(tasks.map((t) => [t.key, t.title])).toEqual([
      ['p1:yearly:mulch-the-rhubarb:2026', 'Mulch the rhubarb'],
      ['p1:harvest:2027-04-01', 'Pull rhubarb'],
    ]);
  });

  it('has no jobs for the time after an established plant is to be cleared', () => {
    const jobs = (from: string, today: string) => {
      const ctx = { crop: rhubarb, frost, today };
      const old = aPlanting(rhubarb, { plan: { clear: { from, to: addDays(from, 14) } } });
      return tasksForPlanting(old, ctx).map((t) => [t.title, t.window.from, t.window.to]);
    };
    const mulch = ['Mulch the rhubarb', '2026-11-15', '2027-02-28'];
    const clear = ['Clear the rhubarb', '2027-06-10', '2027-06-24'];
    expect(jobs('2027-06-10', '2026-12-23')).toEqual([
      mulch,
      ['Pull rhubarb', '2027-04-01', '2027-06-09'],
      clear,
    ]);
    expect(jobs('2027-01-10', '2026-12-23')).toEqual([
      ['Mulch the rhubarb', '2026-11-15', '2027-01-09'],
      ['Clear the rhubarb', '2027-01-10', '2027-01-24'],
    ]);
    // It is late, and still the only thing to do.
    expect(jobs('2027-06-10', '2027-08-01')).toEqual([clear]);
  });

  it('pulls rhubarb again some days after the last time, until the season ends', () => {
    const old = aPlanting(rhubarb, { plan: {}, actual: { firstHarvest: '2025-04-20' } });
    const pull = (today: string, lastPicked: string) =>
      tasksForPlanting(old, { crop: rhubarb, frost, today, lastPicked }).find(
        (t) => t.kind === 'harvest',
      );
    const every = daysBetween('2027-04-20', pull('2027-04-20', '2027-04-20')?.window.from ?? '');
    expect(every).toBeGreaterThan(2);
    const next = addDays('2027-04-20', every);
    expect(pull('2027-04-22', '2027-04-20')).toMatchObject({
      key: 'p1:pick:2027-04-20',
      window: { from: next, to: '2027-07-15' },
    });
    // What was picked last year says nothing about this one.
    expect(pull('2027-04-22', '2026-06-20')?.key).toBe('p1:harvest:2027-04-01');
    expect(pull('2027-07-12', '2027-07-10')?.key).toBe('p1:harvest:2028-04-01');
  });

  it('leaves rhubarb alone until next spring once the last of it was pulled', () => {
    const over = aPlanting(rhubarb, {
      plan: {},
      actual: { firstHarvest: '2025-04-20', lastHarvest: '2027-05-30' },
    });
    const pull = (today: string) =>
      tasksForPlanting(over, { crop: rhubarb, frost, today, lastPicked: '2027-05-30' }).find(
        (t) => t.kind === 'harvest',
      );
    expect(pull('2027-06-10')?.window.from).toBe('2028-04-01');
    expect(pull('2028-04-02')?.window).toEqual({ from: '2028-04-01', to: '2028-07-15' });
  });

  it('does not offer a harvest in the year a crown goes in', () => {
    const young = aPlanting(rhubarb, { actual: { plantOut: '2027-03-01' } }, 2026);
    const tasks = tasksForPlanting(young, { crop: rhubarb, frost, today: '2027-03-10' });
    expect(tasks.some((t) => t.kind === 'harvest')).toBe(false);
  });

  it('looks after rhubarb that was picked, even if nobody logged planting it', () => {
    const jobs = (actual: Planting['actual']) =>
      tasksForPlanting(aPlanting(rhubarb, { actual }, 2026), {
        crop: rhubarb,
        frost,
        today: '2028-05-20',
      }).map((t) => t.title);
    const logged = jobs({ plantOut: '2027-03-01', firstHarvest: '2028-05-10' });
    expect(logged).toContain('Pull rhubarb');
    expect(jobs({ firstHarvest: '2028-05-10' })).toEqual(logged);
  });

  it('leaves the jobs of an established plant until its second year', () => {
    const yearlyCare = [
      { name: 'Cut off old leaves', window: ['07-20', '08-31'] as [string, string] },
      { name: 'Mulch with compost', window: ['02-01', '03-31'] as [string, string] },
    ];
    const crop = {
      ...strawberry,
      perennial: { ...(strawberry.perennial as Required<Crop>['perennial']), yearlyCare },
      protection: [{ type: 'netting' as const, why: 'Birds take ripe fruit' }],
    };
    const jobs = (actual: { plantOut?: string }) =>
      tasksForPlanting(aPlanting(crop, { plan: {}, actual }), { crop, frost, today: '2027-08-10' })
        .filter((t) => t.kind !== 'harvest')
        .map((t) => [t.title, t.window.from]);
    expect(jobs({ plantOut: '2027-08-06' })).toEqual([
      ['Mulch with compost', '2028-02-01'],
      ['Cut off old leaves', '2028-07-20'],
    ]);
    expect(jobs({})).toEqual([
      ['Cut off old leaves', '2027-07-20'],
      ['Mulch with compost', '2028-02-01'],
    ]);
  });

  it.each([
    ['summer-raspberry', 'Cut new canes to 25 cm', 0],
    ['blackberry', 'Cut new plants to 25 cm', 0],
    ['blackcurrant', 'Cut new bushes right down', 0],
    ['globe-artichoke', 'Take off the first buds', 60],
  ])('does what is for a new %s once, and never to one that was there already', (id, job, days) => {
    const crop = builtInCatalogue.crop(id) as Crop;
    const jobs = (today: string, actual: Planting['actual']) =>
      tasksForPlanting(aPlanting(crop, { plan: {}, actual }), { crop, frost, today })
        .filter((t) => t.title === job)
        .map((t) => t.window.from);
    const planted = '2027-03-10';
    const due = addDays(planted, days);
    expect(jobs(due, { plantOut: planted })).toEqual([due]);
    for (const today of ['2027-12-24', '2028-03-10', '2028-06-20', '2029-02-01']) {
      expect(jobs(today, { plantOut: planted })).toEqual([]);
      expect(jobs(today, {})).toEqual([]);
    }
  });

  it('keeps two yearly jobs of the same name apart, whichever comes next', () => {
    const { perennial } = apple as Required<Pick<typeof apple, 'perennial'>>;
    const prune = 'Prune the gooseberries';
    const yearlyCare = [
      { name: prune, window: ['11-15', '03-01'] as [string, string] },
      { name: prune, window: ['06-10', '07-10'] as [string, string] },
    ];
    const gooseberry = { ...apple, perennial: { ...perennial, yearlyCare } };
    const keys = (today: string) =>
      tasksForTree({ id: 't1' }, gooseberry, today)
        .filter((t) => t.kind === 'tree-care')
        .map((t) => [t.key, t.window.from]);
    const winter = ['t1:yearly:prune-the-gooseberries:2027', '2027-11-15'];
    expect(keys('2027-04-01')).toEqual([
      ['t1:yearly:prune-the-gooseberries-2:2027', '2027-06-10'],
      winter,
    ]);
    // Once the summer job has passed, the winter one keeps its key.
    expect(keys('2027-08-01')[0]).toEqual(winter);
  });

  it('prunes and picks the apple tree', () => {
    const tree = { id: 't1' };
    const tasks = tasksForTree(tree, apple, '2026-12-23');
    expect(tasks.map((t) => [t.kind, t.title, t.window.from, t.treeId])).toEqual([
      ['tree-care', 'Winter-prune the apple', '2026-11-15', 't1'],
      ['tree-care', 'Thin the fruit', '2027-06-25', 't1'],
      ['harvest', 'Pick apples', '2027-09-01', 't1'],
    ]);
    const young = tasksForTree({ ...tree, plantedYear: 2026 }, apple, '2026-12-23');
    expect(young.some((t) => t.kind === 'harvest')).toBe(false);
  });

  it('goes back to the apple tree every week or so, until the last of it is in', () => {
    const pick = (today: string, log?: { picked?: string; ended?: string }) =>
      tasksForTree({ id: 't1' }, apple, today, log).find((t) => t.kind === 'harvest')?.window.from;
    expect(pick('2027-09-05')).toBe('2027-09-01');
    const next = pick('2027-09-05', { picked: '2027-09-04' }) ?? '';
    expect(next > '2027-09-05').toBe(true);
    expect(pick(next, { picked: '2027-09-04' })).toBe(next);
    expect(pick('2027-09-20', { picked: '2027-09-18', ended: '2027-09-18' })).toBe('2028-09-01');
    expect(pick('2028-09-02', { picked: '2027-09-18', ended: '2027-09-18' })).toBe('2028-09-01');
  });

  it('says when a tree is picked next: this year, next year, or once it is old enough', () => {
    const season = (today: string, plantedYear?: number, ended?: string) =>
      treeSeason({ plantedYear }, apple, today, { ended })?.from;
    expect(season('2026-12-23')).toBe('2027-09-01');
    expect(season('2027-09-20')).toBe('2027-09-01');
    expect(season('2027-09-20', undefined, '2027-09-18')).toBe('2028-09-01');
    expect(season('2028-08-20', undefined, '2027-09-18')).toBe('2028-09-01');
    expect(season('2026-12-23', 2026)).toBe('2028-09-01');
    // Old enough in the middle of a season.
    const { perennial } = apple as Required<Pick<typeof apple, 'perennial'>>;
    const slow = { ...apple, perennial: { ...perennial, yearsToFirstHarvest: 2.7 } };
    expect(treeSeason({ plantedYear: 2025 }, slow, '2026-12-23')).toEqual({
      from: '2027-09-14',
      to: '2027-10-20',
    });
    expect(treeSeason({}, leek, '2026-12-23')).toBeNull();
  });

  it('knows a tree that takes two years and a quarter to crop', () => {
    const { perennial } = apple as Required<Pick<typeof apple, 'perennial'>>;
    const crop = { ...apple, perennial: { ...perennial, yearsToFirstHarvest: 2.25 } };
    const picks = (plantedYear: number) =>
      tasksForTree({ id: 't1', plantedYear }, crop, '2026-08-20').some((t) => t.kind === 'harvest');
    expect(picks(2024)).toBe(true);
    expect(picks(2025)).toBe(false);
  });
});

describe('words', () => {
  it.each([
    ['Broad bean', 'broad beans'],
    ['Tomato (outdoor)', 'outdoor tomatoes'],
    ['Potato, maincrop', 'maincrop potatoes'],
    ['Onion (sets)', 'onions (sets)'],
    ['Garlic', 'garlic'],
    ['Brussels sprouts', 'Brussels sprouts'],
    ['Florence fennel', 'Florence fennel'],
    ['Radish', 'radishes'],
    ['Strawberry', 'strawberries'],
    ['Pea', 'peas'],
    ['Purple sprouting broccoli', 'purple sprouting broccoli'],
    ['Beetroot', 'beetroot'],
    ['Chilli', 'chillies'],
    ['Redcurrant and whitecurrant', 'redcurrants and whitecurrants'],
    ['Mangetout and sugar snap pea', 'mangetout and sugar snap peas'],
  ])('%s reads as %s', (name, noun) => {
    expect(cropNoun(aCrop({ ...parsnip, name }))).toBe(noun);
  });

  it.each([
    ['Leek', leek, 24, '24 leeks'],
    ['Carrot', parsnip, 1, '1 carrot'],
    ['Carrot', parsnip, 1200, '1,200 carrots'],
    // A plant gives many of these, so it is the plants that are counted.
    ['Tomato', tomato, 6, '6 tomato plants'],
    ['Courgette', { ...tomato, glyph: 'cucurbit' } as const, 1, '1 courgette plant'],
    ['Potato, first early', firstEarlyPotato, 18, '18 first early potato plants'],
    ['Garlic', garlic, 40, '40 garlic plants'],
    ['Purple sprouting broccoli', sproutingBroccoli, 1, '1 purple sprouting broccoli plant'],
    ['Apple', apple, 1, '1 apple tree'],
    ['Plum', apple, 2, '2 plum trees'],
  ])('counts %s', (name, like, count, words) => {
    expect(cropCount(aCrop({ ...like, name }), count)).toBe(words);
  });

  it('writes a crop with its variety as on a plant label', () => {
    expect(titleOf(leek, 'Musselburgh')).toBe('Leek ‘Musselburgh’');
    expect(titleOf(leek, undefined)).toBe('Leek');
  });

  it('names a stage for what is done to that crop, before and after', () => {
    const say = (crop: Crop, methodId?: CropMethod['id']) => {
      const method = methodOf(crop, methodId ?? (crop.methods[0] as CropMethod).id);
      return STAGES.flatMap((stage) =>
        nextPlan({ crop, method }, frost, '2027-01-01')[stage]
          ? [Object.values(stageWords(stage, crop, method)).join(' / ')]
          : [],
      );
    };
    expect(say(tomato)).toEqual([
      'Sow indoors / Sown indoors',
      'Prick out / Pricked out',
      'Start hardening off / Began hardening off',
      'Plant out / Planted out',
      'Start picking / First picked',
      'Finish picking / Last picked',
      'Clear the ground / Cleared',
    ]);
    expect(say(leek, 'direct-sow').slice(0, 3)).toEqual([
      'Sow in a seedbed / Sown in a seedbed',
      'Plant out / Planted out',
      'Start lifting / First lifted',
    ]);
    expect(say(lettuce)[0]).toBe('Sow outdoors / Sown outdoors');
    expect(say(firstEarlyPotato)[0]).toBe('Plant / Planted');
    expect(say(rhubarb).at(-1)).toBe('Start pulling / First pulled');
    expect(say(phacelia).at(-1)).toBe('Cut down / Cut down');
  });
});
