import { describe, expect, it } from 'vitest';
import type { PlotFrost } from '../frost';
import {
  aPlanting,
  firstEarlyPotato,
  leek,
  parsnip,
  runnerBean,
  tomato,
} from '../schedule/test-crops';
import type { Cover, Crop, New, Planting } from '../types';
import { frostRisks, frostWatch, outdatedTaps, tapKeys } from './frost-watch';
import { placePlantings } from './gather';
import { aBed, aRow, forecast, namesOf, outlook, records } from './test-plot';
import { skyWords } from './weather-words';
import { frostWords } from './words';

const today = '2027-05-12';
const tonight = '2027-05-13';

const planted = (crop: Crop, over: Partial<New<Planting>> = {}) =>
  aRow({ ...aPlanting(crop, { bedId: '1', ...over }), id: over.cropId ?? crop.id });

interface Night {
  frostSettings?: PlotFrost;
  on?: string;
  minC?: Record<string, number>;
  hour?: number;
  cover?: Cover;
}

function watch(
  plantings: Planting[],
  { on = today, minC, hour, cover = 'open', frostSettings }: Night = {},
) {
  const cold = minC ?? { [tonight]: -1 };
  const plot = records({ beds: [aBed('1', { cover }), aBed('2')], plantings });
  const view = outlook({ today: on, weather: forecast(on, cold), hour, frostSettings });
  const found = frostWatch(frostRisks(placePlantings(plot, view), view));
  if (!found) return null;
  const { title, text } = frostWords(found, namesOf(plot), on);
  // The space before a unit is one that no line ends on.
  return { ...found, title, text: text.replaceAll('\u00a0', ' ') };
}

const out = planted(tomato, { actual: { sowIndoors: '2027-03-22', plantOut: '2027-05-08' } });

describe('which plants a frost would harm', () => {
  it('names tender crops that are planted out', () => {
    expect(watch([out])).toMatchObject({
      when: 'tonight',
      plants: [{ plantingId: 'tomato', bedId: '1', isHardeningOff: false }],
      title: 'Frost tonight',
      text: 'Down to about −1 °C. Cover the outdoor tomatoes in Bed 1 with fleece before dark.',
    });
  });

  it('says nothing without tender plants out, or without a frost', () => {
    const hardy = [
      planted(leek, { actual: { sowIndoors: '2027-02-20', plantOut: '2027-05-08' } }),
      planted(parsnip, { actual: { sowDirect: '2027-04-01' } }),
    ];
    const indoors = planted(tomato, { actual: { sowIndoors: '2027-03-22' } });
    const planned = planted(runnerBean);
    expect(watch([...hardy, indoors, planned])).toBeNull();
    expect(watch([out], { minC: {} })).toBeNull();
  });

  it('goes by what a thermometer on the plot has taught, and says so', () => {
    const learned = { tempC: -2.5, readings: 6, coldestC: -4, warmestC: -1 };
    const frostSettings = { microclimate: 'average' as const, learned };
    const minC = { [tonight]: 2.5 };
    expect(watch([out], { minC })).toBeNull();
    expect(watch([out], { minC, frostSettings })).toMatchObject({
      title: 'Frost tonight',
      text: 'Down to about 0 °C. Your plot gets about 3 °C colder than the forecast, and this allows for it. Cover the outdoor tomatoes in Bed 1 with fleece before dark.',
    });
  });

  it('says nothing when the weather is not known', () => {
    const plot = records({ plantings: [out] });
    const view = outlook({ today });
    expect(frostWatch(frostRisks(placePlantings(plot, view), view))).toBeNull();
  });

  it('asks for plants that are hardening off to be brought in, also when their bed is covered', () => {
    const hardening = planted(tomato, {
      actual: { sowIndoors: '2027-03-22', hardenOff: '2027-05-05' },
    });
    const mild = { minC: { [tonight]: 1 }, cover: 'polytunnel' } as const;
    expect(watch([hardening], mild)?.plants).toMatchObject([{ isHardeningOff: true }]);
    expect(watch([out], mild)).toBeNull();
    expect(watch([hardening])).toMatchObject({
      plants: [{ isHardeningOff: true }],
      text: 'Down to about −1 °C. Bring in the outdoor tomatoes that you are hardening off.',
    });
  });

  it('leaves out seed and tubers that are not up yet', () => {
    const beans = (sown: string) =>
      planted(runnerBean, { methodId: 'direct-sow', actual: { sowDirect: sown } });
    expect(watch([beans('2027-05-08')])).toBeNull();
    expect(watch([beans('2027-05-01')])?.plants).toHaveLength(1);

    const potatoes = (went: string) =>
      planted(firstEarlyPotato, {
        plan: {
          plantOut: { from: went, to: went },
          firstHarvest: { from: '2027-07-01', to: '2027-07-20' },
        },
        actual: { plantOut: went },
      });
    expect(watch([potatoes('2027-05-09')])).toBeNull();
    expect(watch([potatoes('2027-04-10')])?.plants).toHaveLength(1);
  });

  it('knows how much a cover keeps off', () => {
    const cold = (minC: number) => ({ minC: { [tonight]: minC }, cover: 'fleece' as const });
    expect(watch([out], cold(1))).toBeNull();
    expect(watch([out], cold(-1))?.plants).toHaveLength(1);
  });

  it('leaves out what was harvested long ago and never cleared', () => {
    const night = { on: '2027-12-01', minC: { '2027-12-02': -4 } };
    expect(watch([out], night)).toBeNull();
    const autumn = { on: '2027-10-12', minC: { '2027-10-13': 1 } };
    expect(watch([out], autumn)?.text).toBe(
      'The air goes down to about 1 °C, and the ground gets colder. Pick what is ripe before dark, and cover the outdoor tomatoes in Bed 1.',
    );
    const cleared = { ...out, actual: { ...out.actual, clear: '2027-10-01' } };
    expect(watch([cleared], autumn)).toBeNull();
  });
});

describe('which night it warns of', () => {
  it('puts tonight before a frost later in the week', () => {
    const found = watch([out], { minC: { [tonight]: 1, '2027-05-15': -3 } });
    expect(found).toMatchObject({ when: 'tonight', title: 'Ground frost tonight' });
  });

  it('gives notice of a later one', () => {
    expect(watch([out], { minC: { '2027-05-14': -1 } })).toMatchObject({
      when: 'later',
      title: 'Frost tomorrow night',
      text: 'Down to about −1 °C. Have fleece ready for the outdoor tomatoes in Bed 1.',
    });
    expect(watch([out], { minC: { '2027-05-15': -1 } })).toMatchObject({
      title: 'Frost on the night of Fri 14 May',
      text: 'Down to about −1 °C. Have fleece ready for the outdoor tomatoes in Bed 1.',
    });
  });

  it('calls one possible from three nights ahead, and says why', () => {
    expect(watch([out], { minC: { '2027-05-16': -1 } })).toMatchObject({
      isUnsure: true,
      title: 'Frost possible on the night of Sat 15 May',
      text: 'Down to about −1 °C. That is 3 nights away, so it may well change. Have fleece ready for the outdoor tomatoes in Bed 1.',
    });
    expect(watch([out], { minC: { '2027-05-16': 1 } })?.title).toBe(
      'Ground frost possible on the night of Sat 15 May',
    );
    const inPots = planted(tomato, {
      actual: { sowIndoors: '2027-03-22', hardenOff: '2027-05-05' },
    });
    expect(watch([inPots], { minC: { '2027-05-16': -1 } })?.text).toContain(
      'Be ready to bring in the outdoor tomatoes that you are hardening off.',
    );
  });

  it('counts the nights from the one that is still going on', () => {
    const minC = { '2027-05-15': -1 };
    const at = (hour: number) => watch([out], { minC, hour })?.isUnsure;
    expect([at(2), at(12)]).toEqual([true, false]);
  });

  it('means the same night by "tonight" as the weather does, at every hour', () => {
    const minC = { [today]: 5, [tonight]: -1 };
    for (let hour = 0; hour < 24; hour++) {
      const title = watch([out], { minC, hour })?.title;
      const night = skyWords(forecast(today, minC), { date: today, hour })?.night;
      expect([title, night], `at ${hour}`).toEqual(
        hour < 6
          ? ['Frost on the night of Wed 12 May', 'Down to about 5 °C tonight.']
          : ['Frost tonight', 'Down to about −1 °C tonight.'],
      );
    }
  });

  it('still warns in the small hours, and after dawn says what to look at', () => {
    const cold = { minC: { [today]: -1 } };
    expect(watch([out], { ...cold, hour: 2 })).toMatchObject({
      when: 'tonight',
      title: 'Frost tonight',
      text: 'Down to about −1 °C. Cover the outdoor tomatoes in Bed 1 with fleece.',
    });
    expect(watch([out], { ...cold, hour: 7 })).toMatchObject({
      when: 'last-night',
      title: 'Frost last night',
      text: 'Down to about −1 °C. Check the outdoor tomatoes in Bed 1.',
    });
    expect(watch([out], { ...cold, hour: 10 })).toBeNull();
  });

  it('warns of the next night when both this morning and tonight are cold', () => {
    const minC = { [today]: -1, [tonight]: -2 };
    expect(watch([out], { minC, hour: 7 })).toMatchObject({
      when: 'tonight',
      title: 'Frost tonight',
    });
  });
});

describe('once a warning has been dealt with', () => {
  const potatoes = planted(firstEarlyPotato, {
    bedId: '2',
    plan: { plantOut: { from: '2027-04-10', to: '2027-04-10' } },
    actual: { plantOut: '2027-04-10' },
  });
  const [friday, saturday] = ['2027-05-14', '2027-05-15'];
  /** The potatoes are under fleece, so only a hard frost harms them. */
  const risksOf = (minC: Record<string, number>) => {
    const beds = [aBed('1'), aBed('2', { cover: 'fleece' })];
    const view = outlook({ today, weather: forecast(today, minC) });
    const plot = records({ beds, plantings: [out, potatoes] });
    return { view, risks: frostRisks(placePlantings(plot, view), view) };
  };
  /** Taps what is shown for one forecast, and gives what is stored for that. */
  const tapped = (minC: Record<string, number>) => {
    const shown = frostWatch(risksOf(minC).risks);
    return shown ? tapKeys(shown) : [];
  };
  const next = (minC: Record<string, number>, keys: string[]) => {
    const found = frostWatch(risksOf(minC).risks, (key) => keys.includes(key));
    return found && [found.night.date, ...found.plants.map((plant) => plant.plantingId)];
  };

  it('is quiet about a later night for the same plants', () => {
    const minC = { [friday]: -1, [saturday]: -1 };
    expect(next(minC, [])).toEqual([friday, 'tomato']);
    expect(next(minC, tapped(minC))).toBeNull();
  });

  it('still warns when that night or a later one turns cold enough to harm others too', () => {
    const keys = tapped({ [friday]: 1 });
    expect(next({ [friday]: 1, [saturday]: -5 }, keys)).toEqual([saturday, potatoes.id]);
    expect(next({ [friday]: -5, [saturday]: -5 }, keys)).toEqual([friday, potatoes.id]);
    expect(next({ [tonight]: -5 }, tapped({ [tonight]: 1 }))).toEqual([tonight, potatoes.id]);
  });

  it('warns of a frost that comes before it, and again on the night', () => {
    const keys = tapped({ [saturday]: -1 });
    expect(next({ [friday]: -1, [saturday]: -1 }, keys)).toEqual([friday, 'tomato']);
    expect(next({ [tonight]: -1 }, [`alert:frost-ahead:${tonight}:tomato`])).toEqual([
      tonight,
      'tomato',
    ]);
  });

  it('forgets it when the frost goes, so that one that comes back is announced', () => {
    const keys = tapped({ [saturday]: -1 });
    const outdated = (minC: Record<string, number>, tapKeysNow = keys) => {
      const { risks, view } = risksOf(minC);
      return outdatedTaps(tapKeysNow, risks, view);
    };
    expect(outdated({ [saturday]: -3 })).toEqual([]);
    expect(outdated({ [saturday]: 5 })).toEqual(keys);
    expect(outdated({ [friday]: -1 })).toEqual(keys);
    const others = [
      `alert:frost:${today}:tomato`,
      `alert:frost-after:${saturday}:tomato`,
      `alert:frost-gone:${saturday}:${today}`,
      'alert:frost-ahead:2027-06-20:tomato',
      'month:compost',
    ];
    expect(outdated({}, others)).toEqual([]);
  });
});

describe('several crops', () => {
  it('names each crop once, with its beds', () => {
    const inPots = planted(runnerBean, {
      methodId: 'indoor-sow',
      actual: { sowIndoors: '2027-04-15', hardenOff: '2027-05-06' },
    });
    const second = { ...out, id: 'tomato-2', bedId: '2' };
    expect(watch([out, second, inPots])?.text).toBe(
      'Down to about −1 °C. Cover the outdoor tomatoes in Beds 1 and 2 with fleece before dark. Bring in the runner beans that you are hardening off.',
    );
  });
});
