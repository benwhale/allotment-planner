import { describe, expect, it } from 'vitest';
import type { Plot, Reason, WateringEvent, WateringMethod } from '../types';
import {
  aboutLitres,
  adviceWords,
  amountWords,
  dayWords,
  forWhom,
  growingWords,
  leaveDryWords,
  type PlantingWater,
  patientWords,
  roundAdviceWords,
  roundWhereWords,
  roundWords,
  stateDetail,
  type WaterDay,
  type WateringAdvice,
  type WaterPriority,
  wateringWords,
  whereWords,
  whyWords,
} from '.';

const defaults = {
  soil: 'loam',
  wateringMethod: 'can',
  canLitres: 10,
  hoseLitresPerMin: 12,
} as const;
const today = '2026-06-15'; // a Monday

describe('roundWords', () => {
  const round = { units: 86, litres: 822, urgentUnits: 26 };

  it('says what all of it comes to, and how much of that matters most', () => {
    expect(roundWords(round, defaults)).toBe(
      '86 cans in all, about 820 litres. The 26 that matter most come first.',
    );
    expect(roundWords({ ...round, urgentUnits: 1 }, defaults)).toBe(
      '86 cans in all, about 820 litres. The one that matters most comes first.',
    );
    expect(roundWords({ ...round, units: 69 }, { ...defaults, wateringMethod: 'hose' })).toBe(
      '69 minutes with the hose in all, about 820 litres. The 26 that matter most come first.',
    );
  });

  it('makes no difference where all of it matters as much', () => {
    for (const urgentUnits of [0, 86]) {
      expect(roundWords({ ...round, urgentUnits }, defaults)).toBe(
        '86 cans in all, about 820 litres.',
      );
    }
  });

  it('speaks of the rest once some of it is done, and says so when that was what matters most', () => {
    const rest = { units: 60, litres: 594, urgentUnits: 0 };
    const soFar = { isUnderWay: true, isServed: true };
    expect(roundWords(rest, defaults, soFar)).toBe(
      'What matters most has had its water. The rest would take 60 cans, about 590 litres.',
    );
    // Beetroot was watered, and nothing here was ever in a hurry.
    expect(roundWords(rest, defaults, { isUnderWay: true })).toBe(
      'The rest would take 60 cans, about 590 litres.',
    );
    // The lettuces are done, and the potatoes are not.
    expect(roundWords(round, defaults, soFar)).toBe(
      'The rest would take 86 cans, about 820 litres. The 26 that matter most come first.',
    );
  });
});

describe('forWhom', () => {
  const plant = (cropId: string, because: WaterPriority['because'] = null) => ({
    cropId,
    priority: { rank: because ? 'first' : 'next', because } as WaterPriority,
  });
  const say = (...plantings: ReturnType<typeof plant>[]) =>
    forWhom(plantings, (id) => (id === 'unknown' ? undefined : id));

  it('names what cannot wait with the reason, and then the others', () => {
    expect(say(plant('courgettes', 'planted'))).toBe('Courgettes, newly planted.');
    expect(say(plant('beetroot'), plant('chard'))).toBe('Beetroot and chard.');
    expect(
      say(
        plant('courgettes', 'planted'),
        plant('basil', 'planted'),
        plant('calabrese', 'heads'),
        plant('beetroot'),
      ),
    ).toBe('Courgettes and basil, newly planted. Calabrese, making heads. Then beetroot.');
  });

  it('names a crop once, and two sowings apart when one of them comes first', () => {
    expect(say(plant('leeks'), plant('leeks'))).toBe('Leeks.');
    expect(say(plant('carrots', 'sown'), plant('beetroot'), plant('carrots'))).toBe(
      'Carrots, newly sown. Then beetroot and the other carrots.',
    );
  });

  it('counts the last of many, and leaves out what has no name', () => {
    const many = ['leeks', 'chard', 'kale', 'beetroot'].map((id) => plant(id));
    expect(say(...many)).toBe('Leeks, chard, kale and beetroot.');
    expect(say(...many, plant('swedes'))).toBe('Leeks, chard, kale and 2 more.');
    expect(say(plant('unknown'))).toBe('');
  });
});

describe('amountWords', () => {
  it('gives litres, and what the user pours them with', () => {
    expect(amountWords(38.2, defaults)).toBe('about 40 litres, or 4 cans');
    expect(amountWords(38.2, { ...defaults, canLitres: 5 })).toBe('about 40 litres, or 8 cans');
    expect(amountWords(38.2, { ...defaults, wateringMethod: 'hose' })).toBe(
      'about 40 litres, or 3 minutes with the hose',
    );
    expect(amountWords(38.2, { ...defaults, wateringMethod: 'drip', hoseLitresPerMin: 2 })).toBe(
      'about 40 litres, or 20 minutes of the drip line',
    );
  });

  it('is only as exact as an estimate deserves', () => {
    expect(aboutLitres(0.3)).toBe('about 1 litre');
    expect(aboutLitres(7.4)).toBe('about 7 litres');
    expect(aboutLitres(19.7)).toBe('about 20 litres');
    expect(aboutLitres(32.4)).toBe('about 30 litres');
    expect(aboutLitres(98)).toBe('about 100 litres');
    expect(aboutLitres(134)).toBe('about 130 litres');
    expect(aboutLitres(984)).toBe('about 980 litres');
    expect(aboutLitres(1234)).toBe('about 1,200 litres');
  });

  it('speaks of one can and one minute', () => {
    expect(amountWords(6, defaults)).toBe('about 6 litres, or 1 can');
    expect(amountWords(6, { ...defaults, wateringMethod: 'hose' })).toBe(
      'about 6 litres, or 1 minute with the hose',
    );
  });
});

describe('patientWords', () => {
  const crop = (cropId: string, dryness: number, over: Partial<PlantingWater> = {}) =>
    ({
      cropId,
      dryness,
      daysUntilWater: null,
      leaveDry: null,
      priority: { rank: 'last', because: null },
      ...over,
    }) as PlantingWater;
  const say = (state: 'fine' | 'soon', ...plantings: PlantingWater[]) =>
    patientWords({ state, plantings }, (id) => (id === 'unknown' ? undefined : id));

  it('says why a bed is Fine although its soil is dry', () => {
    expect(say('fine', crop('rhubarb', 0.8))).toBe('Rhubarb can do without for a good while.');
    expect(
      say('fine', crop('onions', 0.9), crop('leeks', 0.7), crop('onions', 0.6), crop('peas', 0.2)),
    ).toBe('Onions and leeks can do without for a good while.');
  });

  it('has nothing to say where nobody would wonder', () => {
    expect(say('fine', crop('rhubarb', 0.3))).toBeNull();
    expect(say('soon', crop('rhubarb', 0.95))).toBeNull();
    expect(say('fine', crop('onions', 0.9, { leaveDry: 'ripening' }))).toBeNull();
    expect(
      say('fine', crop('beetroot', 0.65, { priority: { rank: 'next', because: null } })),
    ).toBeNull();
    expect(say('fine', crop('unknown', 0.9))).toBeNull();
    // It stands beside "Fine for about 8 days".
    expect(say('fine', crop('leeks', 0.9, { daysUntilWater: 7 }))).toBeNull();
    expect(say('fine', crop('leeks', 0.9, { daysUntilWater: 8 }))).toMatch(/^Leeks can do without/);
  });
});

describe('whereWords', () => {
  const whole = { wetted: 1 };
  const small = { wetted: 0.5 };

  it('says where to pour round small plants, unless a drip line does it by itself', () => {
    const words = 'Water close to the plants, not all over the bed.';
    expect(whereWords([whole, small], defaults)).toBe(words);
    expect(whereWords([whole, small], { ...defaults, wateringMethod: 'hose' })).toBe(words);
    expect(whereWords([whole, small], { ...defaults, wateringMethod: 'drip' })).toBeNull();
  });

  it('has nothing to say once they fill their ground, or near enough', () => {
    expect(whereWords([whole, { wetted: 0.8 }], defaults)).toBeNull();
    expect(whereWords([], defaults)).toBeNull();
  });

  it('names the beds of a round that it is for, unless that is all of them', () => {
    const stop = (name: string, ...plantings: { wetted: number }[]) => ({
      name,
      plantings: plantings as PlantingWater[],
    });
    const say = (...stops: ReturnType<typeof stop>[]) =>
      roundWhereWords(stops, (some) => some.map(({ name }) => name).join(' and '), defaults);
    const [lettuces, rocket, mixed] = [
      stop('Bed 1', small),
      stop('Bed 2', whole),
      stop('Bed 3', whole, small),
    ];
    expect(say(lettuces, mixed)).toBe('Water close to the plants, not all over the bed.');
    expect(say(lettuces, rocket, mixed)).toBe(
      'Bed 1 and Bed 3: water close to the plants, not all over the bed.',
    );
    expect([say(rocket), say()]).toEqual([null, null]);
  });
});

describe('growingWords', () => {
  const crop = (over: Partial<PlantingWater> = {}): PlantingWater => ({
    plantingId: 'p',
    cropId: 'lettuce',
    state: 'today',
    dryness: 1.2,
    daysUntilWater: 0,
    young: null,
    leaveDry: null,
    priority: { rank: 'first', because: 'bolts' },
    turn: 0,
    served: null,
    areaM2: 1,
    wetted: 1,
    needLitres: 30,
    ...over,
  });
  const chard = crop({ priority: { rank: 'next', because: null }, turn: 1 });

  it('says to start with what cannot wait, when something else in the bed asks as well', () => {
    expect(growingWords(crop(), [chard], defaults)).toBe(
      'About 30 litres, or 3 cans. Water it first: quick to run to seed when dry.',
    );
    expect(growingWords(crop({ state: 'soon', daysUntilWater: 1 }), [chard], defaults)).toBe(
      'By tomorrow. Water it first: quick to run to seed when dry.',
    );
    expect(growingWords(chard, [crop()], defaults)).toBe('About 30 litres, or 3 cans');
  });

  it('does not say so where it makes no difference', () => {
    const amount = 'About 30 litres, or 3 cans';
    expect(growingWords(crop(), [], defaults)).toBe(amount);
    expect(growingWords(crop(), [crop()], defaults)).toBe(amount);
    // The other wants nothing today.
    expect(growingWords(crop(), [{ ...chard, needLitres: 0 }], defaults)).toBe(amount);
    // It can wait itself, for rain or for longer.
    expect(growingWords(crop(), [chard], defaults, true)).toBe('Can wait for rain');
    expect(growingWords(crop({ turn: 1 }), [{ ...chard, turn: 2 }], defaults)).toBe(amount);
    const fine = crop({ state: 'fine', daysUntilWater: 4, needLitres: 0 });
    expect(growingWords(fine, [chard], defaults)).toBe('For about 4 days');
  });

  it('says why something is left dry, and nothing where there is nothing to say', () => {
    expect(growingWords(crop({ leaveDry: 'ripening' }), [chard], defaults)).toBe(
      leaveDryWords('ripening'),
    );
    const unknown = crop({ state: 'fine', daysUntilWater: null, needLitres: 0 });
    expect(growingWords(unknown, [chard], defaults)).toBeUndefined();
  });
});

describe('stateDetail', () => {
  const water = { needLitres: 0, daysUntilWater: null };

  it('says how much for today, and how long for the rest', () => {
    const say = (over: Partial<Parameters<typeof stateDetail>[0]>) =>
      stateDetail({ state: 'fine', ...water, ...over }, defaults);
    expect(say({ state: 'today', daysUntilWater: 0, needLitres: 40 })).toBe(
      'about 40 litres, or 4 cans',
    );
    expect(say({ state: 'soon', daysUntilWater: 1, needLitres: 40 })).toBe('by tomorrow');
    expect(say({ state: 'soon', daysUntilWater: 3, needLitres: 40 })).toBe('in about 3 days');
    expect(say({ state: 'fine', daysUntilWater: 6 })).toBe('for about 6 days');
  });

  it('asks for nothing where rain may see to it', () => {
    const say = (state: 'soon' | 'today' | 'fine') =>
      stateDetail({ state, daysUntilWater: 6, needLitres: 40 }, defaults, true);
    expect([say('soon'), say('today')]).toEqual(['can wait for rain', 'can wait for rain']);
    expect(say('fine')).toBe('for about 6 days');
  });

  it('adds nothing where there is nothing to add', () => {
    expect(stateDetail({ state: 'fine', ...water }, defaults)).toBeUndefined();
    expect(stateDetail({ state: 'wet', ...water, daysUntilWater: 9 }, defaults)).toBeUndefined();
  });
});

describe('adviceWords', () => {
  const rain = { mm: 9, from: '2026-06-18', to: '2026-06-18', probPct: 80 };
  const say = (over: Partial<WateringAdvice>) =>
    adviceWords({ action: 'water', reasons: [], ...over }, today);

  it('says when to hold off, how much is coming and how likely that is', () => {
    expect(say({ action: 'hold-off', rain })).toBe(
      'Hold off: about 9 mm of rain is expected on Thu 18 Jun (80% likely).',
    );
    const when = (from: string, to: string) =>
      say({ action: 'hold-off', rain: { ...rain, from, to } })?.match(/expected (.*) \(/)?.[1];
    expect(when('2026-06-15', '2026-06-15')).toBe('later today');
    expect(when('2026-06-16', '2026-06-16')).toBe('tomorrow');
    expect(when('2026-06-15', '2026-06-16')).toBe('by the end of tomorrow');
    expect(when('2026-06-16', '2026-06-17')).toBe('by Wed 17 Jun');
  });

  it('says what to do about rain that may not come', () => {
    expect(say({ action: 'maybe-rain', rain: { ...rain, probPct: 50 } })).toBe(
      'About 9 mm of rain is possible on Thu 18 Jun (50% likely). If it stays dry, water then.',
    );
  });

  const coming = (probPct: number): Reason => ({
    kind: 'forecast-rain',
    mm: 9,
    date: '2026-06-18',
    probPct,
  });

  it('says why rain on its way is no reason to wait', () => {
    expect(say({ cannotWait: 'dry' })).toMatch(/too dry here to wait/);
    const young = say({ cannotWait: 'young', reasons: [coming(70)] });
    expect(young).toBe('Rain is on its way, but young plants can’t wait for it.');
  });

  it('says it once for a round of beds, whatever keeps each of them from waiting', () => {
    const round = (...all: Partial<WateringAdvice>[]) =>
      roundAdviceWords(
        all.map((over) => ({ advice: { action: 'water', reasons: [], ...over } })),
        today,
      );
    const dry = { cannotWait: 'dry' } as const;
    const young: Partial<WateringAdvice> = { cannotWait: 'young', reasons: [coming(70)] };
    expect(round(dry, dry)).toMatch(/too dry here to wait/);
    expect(round(dry, young, {})).toBe('Rain is on its way, but these can’t wait for it.');
    expect(round({}, {})).toBeNull();
    expect(round()).toBeNull();
  });

  it('is silent when no rain is coming, or none gets in', () => {
    expect(say({})).toBeNull();
    expect(say({ action: 'none' })).toBeNull();
    expect(say({ cannotWait: 'young' })).toBeNull();
    expect(say({ cannotWait: 'covered' })).toBeNull();
  });

  it('does not call rain that may not come on its way', () => {
    expect(say({ cannotWait: 'young', reasons: [coming(69)] })).toBeNull();
  });
});

describe('whyWords', () => {
  const reasons: Reason[] = [
    { kind: 'rain', mm: 3, days: 9 },
    { kind: 'et', mm: 31, days: 9 },
    { kind: 'tree', treeId: 't1', sharePct: 20 },
    { kind: 'forecast-rain', mm: 9, date: '2026-06-18', probPct: 80 },
  ];
  const names = { tree: () => 'Apple tree' };
  const past =
    '3 mm of rain in the last 9 days, against about 31 mm used by sun, wind and plants. Apple tree takes about 20% of the water.';

  const ahead = 'About 9 mm of rain expected on Thu 18 Jun (80% likely).';
  const say = (advice: Omit<WateringAdvice, 'reasons'>) =>
    whyWords({ reasons, advice: { ...advice, reasons } }, names);

  it('gives the reasons in full', () => {
    expect(say({ action: 'none' })).toBe(`${past} ${ahead}`);
    // The advice says only that rain is on its way. How much and when is still to be told.
    expect(say({ action: 'water', cannotWait: 'dry' })).toBe(`${past} ${ahead}`);
  });

  it('does not repeat what the advice says', () => {
    const rain = { mm: 9, from: '2026-06-18', to: '2026-06-18', probPct: 80 };
    expect(say({ action: 'hold-off', rain })).toBe(past);
  });
});

describe('leaveDryWords', () => {
  it('says why a crop is not to be watered', () => {
    expect(leaveDryWords('sprouting')).toMatch(/shoots/);
    expect(leaveDryWords('ripening')).toMatch(/ripen/);
  });
});

describe('wateringWords', () => {
  const say = (
    kind: WateringEvent['kind'],
    litres: number,
    { method = 'can', ...over }: Partial<Plot['defaults']> & { method?: WateringMethod } = {},
  ) => wateringWords({ kind, litres, method }, { ...defaults, ...over });

  it('puts it as the user did', () => {
    expect(say('soak', 38)).toBe('A good soak, about 40 litres');
    expect(say('light', 20)).toBe('A light watering, about 20 litres');
    expect(say('cans', 30)).toBe('3 cans, 30 litres');
    expect(say('litres', 38)).toBe('38 litres');
    expect(say('minutes', 36, { method: 'hose' })).toBe('3 minutes with the hose, about 35 litres');
    const drip = { method: 'drip', wateringMethod: 'drip', hoseLitresPerMin: 2 } as const;
    expect(say('minutes', 60, drip)).toBe('30 minutes of the drip line, about 60 litres');
  });

  it('says which butt it came from', () => {
    const event = { kind: 'cans', litres: 30, method: 'can' } as const;
    expect(wateringWords(event, defaults, { name: 'Water butt' })).toBe(
      '3 cans, 30 litres from the water butt',
    );
    expect(wateringWords(event, defaults, { name: 'Blue barrel' })).toBe(
      '3 cans, 30 litres from Blue barrel',
    );
  });

  it('counts cans that do not hold a whole number of litres', () => {
    // 3 × 7.5 = 22.5, which is kept as 23.
    expect(say('cans', 23, { canLitres: 7.5 })).toBe('3 cans, 23 litres');
  });

  it('falls back on litres when the can or the hose is not the one it was', () => {
    expect(say('cans', 30, { canLitres: 9 })).toBe('30 litres');
    expect(say('cans', 5, { canLitres: 12 })).toBe('5 litres');
    const changed = { hoseLitresPerMin: 14 };
    expect(say('minutes', 36, { method: 'hose', ...changed })).toBe('The hose, about 35 litres');
    // The flow in Settings is that of whichever the user has now.
    const drip = { wateringMethod: 'drip', hoseLitresPerMin: 2 } as const;
    expect(say('minutes', 36, { method: 'hose', ...drip })).toBe('The hose, about 35 litres');
    expect(say('minutes', 60, { method: 'drip', hoseLitresPerMin: 12 })).toBe(
      'The drip line, about 60 litres',
    );
  });
});

describe('dayWords', () => {
  const day = (over: Partial<WaterDay> = {}): string =>
    dayWords({
      date: '2026-06-12',
      when: 'past',
      state: 'fine',
      rainMm: 0,
      rainSource: 'observed',
      wateredMm: 0,
      wateredLitres: 0,
      usedMm: 3,
      dryness: 0.5,
      ...over,
    });

  it('tells a day that is over', () => {
    expect(day()).toBe('No rain.');
    expect(day({ rainMm: 0.4 })).toBe('No rain.');
    expect(day({ rainMm: 3.2 })).toBe('3 mm of rain.');
    expect(day({ rainMm: 3.2, rainSource: 'gauge' })).toBe('3 mm in your rain gauge.');
    expect(day({ rainMm: 3.2, wateredLitres: 38, soilCheck: 'moist' })).toBe(
      '3 mm of rain. Watered, about 40 litres. You found it moist.',
    );
    expect(day({ rainSource: 'filled', wateredLitres: 38 })).toBe(
      'No weather data for this day. Watered, about 40 litres.',
    );
  });

  it('says that no rain gets in under cover, and never that none fell', () => {
    expect(day({ isCovered: true, wateredLitres: 38 })).toBe(
      'Under cover, so no rain. Watered, about 40 litres.',
    );
    const ahead = { when: 'forecast', rainSource: 'forecast' } as const;
    expect(day({ ...ahead, isCovered: true })).toBe('Under cover, so no rain.');
  });

  it('tells today, with what is still to come', () => {
    const today = { when: 'today' } as const;
    expect(day({ ...today, forecast: { rainMm: 0, probPct: 5 } })).toBe('No rain.');
    expect(day({ ...today, forecast: { rainMm: 4.3, probPct: 80 } })).toBe(
      'About 4 mm of rain likely (80%).',
    );
    expect(day({ ...today, rainMm: 2, forecast: { rainMm: 4.3, probPct: 45 } })).toBe(
      '2 mm of rain. About 4 mm more rain possible (45%).',
    );
  });

  it('tells a day to come', () => {
    const ahead = { when: 'forecast', rainSource: 'forecast' } as const;
    expect(day({ ...ahead, forecast: { rainMm: 0.2, probPct: 10 } })).toBe('No rain expected.');
    expect(day({ ...ahead, forecast: { rainMm: 6, probPct: 69 } })).toBe(
      'About 6 mm of rain possible (69%).',
    );
    expect(day({ when: 'forecast', rainSource: 'filled' })).toBe('No weather data for this day.');
  });
});
