import { describe, expect, it } from 'vitest';
import { buildCatalogue } from '../../data/crops';
import { builtInProblems } from '../../data/problems';
import { addDays } from '../dates';
import { describeReasons } from '../reasons';
import { aDay } from '../schedule/test-crops';
import { placePlantings } from '../tasks';
import { aBed, aRow, namesOf, outlook, records } from '../tasks/test-plot';
import type { Alert, Bed, Planting, Problem, RainReading, TaskState, WeatherDay } from '../types';
import { alertPlants, alerts, decisionKeys, meshedBeds, putOffUntil } from '.';
import { blightPeriods } from './weather';

const library = buildCatalogue([], []);

/** Weather from 20 days back to 7 days ahead: mild, dry air, and a useful rain five days ago. */
function weatherAround(
  today: string,
  over: Record<number, Partial<WeatherDay>> = {},
): WeatherDay[] {
  return Array.from({ length: 28 }, (_, i) => {
    const n = i - 20;
    const mild = { tMinC: 11, tMaxC: 19, rainMm: n === -5 ? 8 : 0, gustKmh: 25, humidHours90: 3 };
    return aDay(addDays(today, n), { ...mild, ...over[n] });
  });
}
const damp = { humidHours90: 8 };

type Sown = Partial<Planting> & Pick<Planting, 'cropId' | 'methodId' | 'actual'>;

function row(id: string, over: Sown): Planting {
  const crop = library.crop(over.cropId);
  if (!crop?.methods.some((method) => method.id === over.methodId)) {
    throw new Error(`${over.cropId} is not grown by ${over.methodId}`);
  }
  return aRow({
    id,
    plotId: 'plot',
    bedId: '1',
    layout: 'rows',
    plan: {},
    seed: 1,
    ...over,
  } as Planting);
}

const potatoes = row('potatoes', {
  cropId: 'potato-maincrop',
  methodId: 'tubers',
  actual: { plantOut: '2027-04-15' },
});
const carrots = row('carrots', {
  cropId: 'carrot',
  methodId: 'direct-sow',
  actual: { sowDirect: '2027-04-10' },
});
const leeks = row('leeks', {
  cropId: 'leek',
  methodId: 'indoor-sow',
  bedId: '2',
  actual: { sowIndoors: '2027-03-20', plantOut: '2027-06-10' },
});

interface Setting {
  today: string;
  weather?: WeatherDay[];
  beds?: Bed[];
  states?: TaskState[];
  rainReadings?: RainReading[];
  problems?: readonly Problem[];
}

function look(
  plantings: Planting[],
  { today, weather, beds, states = [], rainReadings, problems = builtInProblems }: Setting,
) {
  const all = records({ plantings, ...(beds && { beds }) });
  const view = outlook({ today, library, weather, hour: 9 });
  const placed = placePlantings(all, view);
  const decisions = new Map(states.map((state) => [state.taskKey, state]));
  const found = alerts(placed, problems, { ...view, rainReadings }, decisions);
  return { found, placed, plants: (alert: Alert) => alertPlants(alert, placed, namesOf(all)) };
}
const ofKind = (found: Alert[], kind: Alert['kind']) => found.filter((a) => a.kind === kind);

const decided = (alert: Alert | undefined, over: Partial<TaskState>): TaskState[] =>
  (alert ? decisionKeys(alert) : []).map((taskKey) => ({
    id: taskKey,
    createdAt: 0,
    updatedAt: 0,
    deletedAt: null,
    rev: 1,
    taskKey,
    state: 'done',
    ...over,
  }));

describe('blightPeriods', () => {
  const day = (date: string, tMinC: number, humidHours90?: number) =>
    aDay(date, { tMinC, humidHours90 });

  it('takes two days in a row that are warm and damp enough', () => {
    const days = [
      day('2027-07-01', 12, 9),
      day('2027-07-02', 12, 5), // too dry
      day('2027-07-03', 9.9, 9), // too cold
      day('2027-07-04', 10, 6),
      day('2027-07-05', 13, 7),
      day('2027-07-06', 13), // nobody knows
    ];
    expect(blightPeriods(days)).toEqual([
      { from: '2027-07-04', to: '2027-07-05', minC: 10, humidHours: 6 },
    ]);
  });

  it('does not join days with a gap between them', () => {
    expect(blightPeriods([day('2027-07-01', 12, 9), day('2027-07-03', 12, 9)])).toEqual([]);
  });
});

describe('blight', () => {
  const today = '2027-07-12'; // a Monday
  const weather = weatherAround(today, { 3: damp, 4: damp });

  it('is raised for potatoes, with what to do and when it stops', () => {
    const { found, plants } = look([potatoes, carrots], { today, weather });
    const [alert] = ofKind(found, 'blight');
    expect(alert).toMatchObject({
      title: 'Blight weather Thursday and Friday',
      severity: 3,
      problemId: 'late-blight',
      affects: [{ plantingId: 'potatoes' }],
      from: '2027-07-15',
      to: '2027-07-23',
    });
    expect(alert?.whatToDo).toContain('cut the tops off');
    expect(alert?.whatToDo).not.toContain('tomatoes');
    expect(alert && plants(alert)).toBe('The maincrop potatoes in Bed 1.');
    expect(describeReasons(alert?.reasons ?? [])).toContain('very damp air for 8 hours');
  });

  it('is not raised without potatoes or tomatoes, before they are up, or out of season', () => {
    expect(ofKind(look([carrots], { today, weather }).found, 'blight')).toEqual([]);
    const planned = { ...potatoes, actual: {} };
    expect(
      ofKind(
        look([planned], {
          today: '2027-04-01',
          weather: weatherAround('2027-04-01', { 1: damp, 2: damp }),
        }).found,
        'blight',
      ),
    ).toEqual([]);
  });

  it('leaves out a variety that resists it', () => {
    const sarpo = library
      .crop('potato-maincrop')
      ?.varieties.find((v) => v.resistances?.includes('late-blight'));
    expect(sarpo).toBeDefined();
    const { found } = look([{ ...potatoes, varietyId: sarpo?.id }], { today, weather });
    expect(ofKind(found, 'blight')).toEqual([]);
  });

  it('names the next spell of two, not the dry days between them', () => {
    const spells = { '-6': damp, '-5': damp, 3: damp, 4: damp } as Record<number, typeof damp>;
    const { found } = look([potatoes], { today, weather: weatherAround(today, spells) });
    expect(ofKind(found, 'blight')[0]).toMatchObject({
      title: 'Blight weather Thursday and Friday',
      from: '2027-07-15',
    });
  });

  it('goes on for a week after the weather, and then stops', () => {
    const passed = { '-4': damp, '-3': damp } as Record<number, Partial<WeatherDay>>;
    const after = look([potatoes], { today, weather: weatherAround(today, passed) });
    expect(ofKind(after.found, 'blight')[0]?.title).toBe('Blight may show now');
    const longAgo = { '-9': damp, '-8': damp } as Record<number, Partial<WeatherDay>>;
    const later = look([potatoes], { today, weather: weatherAround(today, longAgo) });
    expect(ofKind(later.found, 'blight')).toEqual([]);
  });

  it('does not go by a forecast for next week', () => {
    const { found } = look([potatoes], {
      today,
      weather: weatherAround(today, { 6: damp, 7: damp }),
    });
    expect(ofKind(found, 'blight')).toEqual([]);
  });

  it('is quiet for a week once it is dealt with, and all year when dismissed', () => {
    const [alert] = ofKind(look([potatoes], { today, weather }).found, 'blight');
    const seen = (states: TaskState[], on: string) =>
      ofKind(
        look([potatoes], { today: on, states, weather: weatherAround(on, { 1: damp, 2: damp }) })
          .found,
        'blight',
      ).length;
    const done = decided(alert, { doneAt: today });
    expect(seen(done, '2027-07-18')).toBe(0);
    expect(seen(done, '2027-07-19')).toBe(1);
    expect(seen(decided(alert, { state: 'dismissed' }), '2027-08-20')).toBe(0);
    const later = decided(alert, { state: 'snoozed', until: '2027-07-13' });
    expect(seen(later, today)).toBe(0);
    expect(seen(later, '2027-07-13')).toBe(1);
    // A crop that went in since has not been dealt with.
    const more = look([potatoes, { ...potatoes, id: 'more' }], { today, weather, states: done });
    expect(ofKind(more.found, 'blight')[0]?.affects).toEqual([{ plantingId: 'more' }]);
  });
});

describe('covers', () => {
  const kale = row('kale', {
    cropId: 'kale',
    methodId: 'indoor-sow',
    actual: { sowIndoors: '2027-04-10', plantOut: '2027-05-25' },
  });
  const meshed = [aBed('1', { cover: 'mesh' }), aBed('2', { cover: 'mesh' })];

  it('asks for mesh a week before carrot fly is about', () => {
    expect(look([carrots], { today: '2027-04-23' }).found).toEqual([]);
    const [alert, ...others] = look([carrots], { today: '2027-04-27' }).found;
    expect(others).toEqual([]);
    expect(alert).toMatchObject({
      kind: 'pest-window',
      title: 'Cover against carrot fly',
      problemId: 'carrot-fly',
      from: '2027-05-01',
      // The day by which these are likely to be lifted. The flies are about for a month more.
      to: '2027-09-29',
    });
  });

  it('leaves the mesh on carrots all summer, because the second flies come in July', () => {
    const [spring] = look([carrots], { today: '2027-05-03' }).found;
    const states = decided(spring, { doneAt: '2027-05-03' });
    for (const today of ['2027-07-01', '2027-07-10', '2027-07-28', '2027-10-31']) {
      expect(look([carrots], { today, beds: meshed }).found, today).toEqual([]);
      expect(look([carrots], { today, states }).found, today).toEqual([]);
    }
    const parsnips = { ...carrots, id: 'parsnips', cropId: 'parsnip' };
    const [off] = look([parsnips], { today: '2027-11-02', beds: meshed }).found;
    expect(off).toMatchObject({ title: 'The mesh can come off', from: '2027-10-31' });
  });

  it('says nothing without a host, and nothing of a bed that is covered', () => {
    expect(look([potatoes], { today: '2027-05-03' }).found).toEqual([]);
    expect(look([carrots], { today: '2027-05-03', beds: meshed }).found).toEqual([]);
  });

  it('names several pests of a crop in one warning, for one stretch of cover', () => {
    const [alert, ...others] = look([leeks], { today: '2027-06-15' }).found;
    expect(others).toEqual([]);
    expect(alert?.title).toBe('Cover against leek moth and allium leaf miner');
    expect(alert?.problemId).toBeUndefined();
    expect(alert).toMatchObject({ from: '2027-06-10', to: '2027-11-30' });
  });

  it('gives each group of crops a key of its own', () => {
    const { found } = look([carrots, kale], { today: '2027-06-01' });
    expect(found.map((alert) => alert.title).sort()).toEqual([
      'Cover against cabbage caterpillars',
      'Cover against carrot fly',
    ]);
    expect(new Set(found.map((alert) => alert.key)).size).toBe(2);
  });

  it('says when the mesh can come off, if there was any', () => {
    const today = '2027-11-04';
    expect(look([kale], { today }).found).toEqual([]);
    const [alert] = look([kale], { today, beds: meshed }).found;
    expect(alert?.title).toBe('The mesh can come off');
    expect(alert?.whatToDo).toContain('netting');
    // Nobody has to tell the bed about it: that the warning was dealt with says as much.
    const [before] = look([kale], { today: '2027-06-01' }).found;
    const states = decided(before, { doneAt: '2027-06-01' });
    expect(look([kale], { today: '2027-08-01', states }).found).toEqual([]);
    expect(look([kale], { today, states }).found).toHaveLength(1);
    expect(look([kale], { today: '2027-11-20', states }).found).toEqual([]);
  });

  /** As if a pest of carrots were about twice, with time between to take the mesh off. */
  const problems = builtInProblems.map(
    (problem): Problem =>
      problem.id === 'carrot-fly'
        ? {
            ...problem,
            riskWindows: [
              ['05-01', '06-30'],
              ['08-01', '09-30'],
            ],
          }
        : problem,
  );

  it('leaves the mesh on for as long as another crop in the bed needs it', () => {
    const together = [carrots, { ...leeks, bedId: '1' }];
    const beds = [aBed('1', { cover: 'mesh' })];
    expect(look(together, { today: '2027-07-05', beds, problems }).found).toEqual([]);
    const alone = look([carrots, leeks], { today: '2027-07-05', beds, problems });
    const off = alone.found.find((alert) => alert.title === 'The mesh can come off');
    expect(off?.affects).toEqual([{ plantingId: 'carrots' }]);
    expect(off && meshedBeds(off, alone.placed)).toEqual(['1']);
  });

  it('warns of the second time that a pest is about, once the mesh is off', () => {
    const today = '2027-07-28';
    const { found, placed } = look([carrots], { today, problems });
    expect(found.map((alert) => alert.title)).toEqual(['Cover against carrot fly']);
    expect(found[0] && meshedBeds(found[0], placed)).toEqual([]);
    expect(look([carrots], { today, beds: meshed, problems }).found).toEqual([]);
    // "Not this year" holds for both times, and "It's covered" for one.
    const [spring] = look([carrots], { today: '2027-05-03', problems }).found;
    const refused = decided(spring, { state: 'dismissed' });
    expect(look([carrots], { today, states: refused, problems }).found).toEqual([]);
    const covered = decided(spring, { doneAt: '2027-05-03' });
    expect(look([carrots], { today, states: covered, problems }).found).toHaveLength(1);
  });

  it('takes a ticked job of covering with mesh for a cover, for the season that comes next', () => {
    const [warned] = look([carrots], { today: '2027-05-03', problems }).found;
    const [state] = decided(warned, { doneAt: '2027-04-17' });
    const states = state ? [{ ...state, taskKey: 'carrots:protect:mesh' }] : [];
    const titles = (today: string) =>
      look([carrots], { today, states, problems }).found.map((alert) => alert.title);
    expect(titles('2027-05-03')).toEqual([]);
    expect(titles('2027-07-05')).toEqual(['The mesh can come off']);
    expect(titles('2027-07-28')).toEqual(['Cover against carrot fly']);
  });

  it('warns again in the new year, whatever was ticked the year before', () => {
    const garlic = row('garlic', {
      cropId: 'garlic',
      methodId: 'autumn-sets',
      actual: { plantOut: '2026-10-20' },
    });
    const broccoli = row('broccoli', {
      cropId: 'purple-sprouting-broccoli',
      methodId: 'indoor-sow',
      actual: { sowIndoors: '2027-04-20', plantOut: '2027-06-20' },
    });
    const titles = (planting: Planting, doneAt: string, today: string) => {
      const [warned] = look([carrots], { today: '2027-05-03' }).found;
      const taskKey = `${planting.id}:protect:mesh`;
      const states = decided(warned, { doneAt }).map((state) => ({ ...state, taskKey }));
      return look([planting], { today, states }).found.map((alert) => alert.title);
    };
    expect(titles(garlic, '2026-10-22', '2026-11-10')).toEqual([]);
    expect(titles(garlic, '2026-10-22', '2027-03-25')).toHaveLength(1);
    expect(titles(broccoli, '2027-06-22', '2027-08-01')).toEqual([]);
    expect(titles(broccoli, '2027-06-22', '2028-04-15')).toHaveLength(1);
    // Put on after the last pest of the year, it is there for the first one of the next.
    expect(titles(garlic, '2026-12-10', '2027-03-25')).toEqual([]);
  });

  it('keeps the cover on no longer than the crop is there, and leaves fleece alone', () => {
    const garlic = row('garlic', {
      cropId: 'garlic',
      methodId: 'autumn-sets',
      actual: { plantOut: '2026-10-20' },
    });
    const [alert] = look([garlic], { today: '2027-03-25' }).found;
    expect(alert?.to.slice(0, 7)).toMatch(/^2027-0[678]$/);
    expect(alert?.whatToDo).toContain('until about');
    const fleeced = [aBed('1', { cover: 'fleece' })];
    expect(look([kale], { today: '2027-11-04', beds: fleeced }).found).toEqual([]);
  });

  it('covers peas only while they flower in the season of the moth', () => {
    const peas = (sown: string) =>
      row('peas', { cropId: 'pea', methodId: 'direct-sow', actual: { sowDirect: sown } });
    const titles = (sown: string, today: string) =>
      look([peas(sown)], { today }).found.map((alert) => alert.title);
    expect(titles('2027-04-15', '2027-06-20')).toEqual(['Cover against pea moth']);
    expect(titles('2027-06-20', '2027-07-02')).toEqual([]);
  });
});

describe('wind, heat and dry spells', () => {
  const today = '2027-08-02';
  const beans = row('beans', {
    cropId: 'runner-bean',
    methodId: 'direct-sow',
    actual: { sowDirect: '2027-05-20' },
  });
  const lettuces = row('lettuces', {
    cropId: 'lettuce-loose-leaf',
    methodId: 'direct-sow',
    actual: { sowDirect: '2027-06-25' },
  });
  const tomatoes = row('tomatoes', {
    cropId: 'tomato',
    methodId: 'indoor-sow',
    bedId: '2',
    actual: { sowIndoors: '2027-03-15', plantOut: '2027-06-01' },
  });

  it('warns of gusts where something is tall, and more so of a gale', () => {
    const wind = (kmh: number, plantings = [beans, lettuces]) =>
      ofKind(
        look(plantings, { today, weather: weatherAround(today, { 1: { gustKmh: kmh } }) }).found,
        'wind',
      );
    expect(wind(49)).toEqual([]);
    expect(wind(58)[0]).toMatchObject({
      title: 'Strong wind tomorrow',
      severity: 2,
      affects: [{ plantingId: 'beans' }],
      from: '2027-08-03',
      to: '2027-08-03',
    });
    expect(wind(58)[0]?.whatToDo).toContain('canes');
    expect(wind(58, [lettuces])).toEqual([]);
    expect(wind(74)[0]).toMatchObject({ title: 'Gales tomorrow', severity: 3 });
    // Whoever has seen to the canes for the wind still hears of the gale.
    expect(wind(74)[0]?.key).not.toBe(wind(58)[0]?.key);
  });

  it('warns of wind where a cover could blow off', () => {
    const { found } = look([lettuces], {
      today,
      beds: [aBed('1', { cover: 'fleece' })],
      weather: weatherAround(today, { 0: { gustKmh: 60 } }),
    });
    expect(ofKind(found, 'wind')[0]?.whatToDo).toBe('Weigh down or peg the edges of covers.');
  });

  it('warns of heat for what runs to seed, and for what is under glass', () => {
    const hot = { 1: { tMaxC: 28 }, 2: { tMaxC: 31 } };
    const { found } = look([lettuces, tomatoes, beans], {
      today,
      beds: [aBed('1'), aBed('2', { cover: 'greenhouse' })],
      weather: weatherAround(today, hot),
    });
    const heat = ofKind(found, 'heat');
    expect(heat.map(({ title, affects }) => [title, affects.map((a) => a.plantingId)])).toEqual([
      ['Very hot under cover tomorrow and Wednesday', ['tomatoes']],
      ['Hot weather tomorrow and Wednesday', ['lettuces']],
    ]);
    expect(describeReasons(heat[0]?.reasons ?? [])).toBe('About 31 °C expected on Wed 4 Aug.');
  });

  it('warns of a dry spell after ten days without useful rain, unless rain is coming', () => {
    const dry = (over: Record<number, Partial<WeatherDay>>, beds?: Bed[]) =>
      ofKind(
        look([tomatoes, lettuces], {
          today,
          ...(beds && { beds }),
          weather: weatherAround(today, over),
        }).found,
        'dry-spell',
      );
    const none = { '-5': { rainMm: 1 } } as Record<number, Partial<WeatherDay>>;
    expect(dry({})).toEqual([]);
    expect(dry(none)[0]).toMatchObject({
      title: 'A long dry spell',
      severity: 1,
      affects: [{ plantingId: 'tomatoes' }],
    });
    expect(dry(none)[0]?.whatToDo).toContain('blossom end rot and split fruit');
    expect(dry({ ...none, 1: { rainMm: 12 } })).toEqual([]);
    expect(dry(none, [aBed('1'), aBed('2', { cover: 'greenhouse' })])).toEqual([]);
  });

  it('goes by the rain gauge, and by no day that nobody knows the rain of', () => {
    const none = { '-5': { rainMm: 1 } } as Record<number, Partial<WeatherDay>>;
    const weather = weatherAround(today, none);
    const dry = (over: Partial<Setting>) =>
      ofKind(look([tomatoes], { today, weather, ...over }).found, 'dry-spell').length;
    expect(dry({})).toBe(1);
    const reading = {
      id: 'r',
      createdAt: Date.parse('2027-08-02T06:00:00Z'),
      updatedAt: 0,
      deletedAt: null,
      rev: 1,
      plotId: 'plot',
      date: '2027-08-01',
      mm: 14,
    };
    expect(dry({ rainReadings: [reading] })).toBe(0);
    const missing = weather.filter((day) => day.date !== '2027-07-30');
    expect(dry({ weather: missing })).toBe(0);
  });

  it('says nothing of the weather when there is none', () => {
    expect(look([beans, tomatoes, lettuces], { today }).found).toEqual([]);
  });

  it('puts the most severe first', () => {
    const weather = weatherAround(today, {
      1: { ...damp, tMaxC: 29 },
      2: { ...damp, gustKmh: 55 },
    });
    const { found } = look([tomatoes, beans, lettuces], { today, weather });
    expect(found.map((alert) => alert.kind)).toEqual(['blight', 'heat', 'wind']);
  });
});

describe('putOffUntil', () => {
  it('waits a day for the weather and a week for a pest', () => {
    const alert = { kind: 'wind' } as Alert;
    expect(putOffUntil(alert, '2027-08-31')).toBe('2027-09-01');
    expect(putOffUntil({ ...alert, kind: 'pest-window' }, '2027-08-31')).toBe('2027-09-07');
  });
});
