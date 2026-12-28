import { describe, expect, it } from 'vitest';
import { aPlanting, tomato } from '../schedule/test-crops';
import type { Cover, FrostSeen } from '../types';
import { lookAtFrost } from './frost-shift';
import { frostRisks, frostWatch } from './frost-watch';
import { placePlantings } from './gather';
import { aBed, aRow, forecast, namesOf, outlook, records } from './test-plot';
import { frostGoneWords, frostWords } from './words';

const today = '2027-05-12';
// The mornings on which these nights end.
const [friday, saturday, sunday] = ['2027-05-15', '2027-05-16', '2027-05-17'];
const out = aRow({
  ...aPlanting(tomato, {
    bedId: '1',
    actual: { sowIndoors: '2027-03-22', plantOut: '2027-05-08' },
  }),
  id: 'tomato',
});

interface Visit {
  on?: string;
  hour?: number;
  forecastAt: number;
  plotAt?: number;
  cover?: Cover;
  isOut?: boolean;
}

/** Looks at Today, and returns what it says and what it remembers. */
function look(
  seen: FrostSeen | null,
  minC: Record<string, number>,
  { on = today, hour = 12, forecastAt, plotAt = 1, cover = 'open', isOut = true }: Visit,
) {
  const plot = records({ beds: [aBed('1', { cover })], plantings: isOut ? [out] : [] });
  const view = outlook({ today: on, hour, weather: forecast(on, minC) });
  const plantings = placePlantings(plot, view);
  const risks = frostRisks(plantings, view);
  const { news, shift } = lookAtFrost(seen, {
    plantings,
    outlook: view,
    risks,
    plotAt,
    forecastAt,
  });
  const watch = frostWatch(risks);
  const words = watch
    ? frostWords(watch, namesOf(plot), on, shift)
    : shift && frostGoneWords(shift, on);
  const plain = words && { title: words.title, text: words.text.replaceAll('\u00a0', ' ') };
  return { news, shift, seen: news ?? seen, words: plain };
}

const first = () => look(null, { [saturday]: -1 }, { forecastAt: 1 }).seen;

describe('a forecast that has changed', () => {
  it('is told when the frost moves to a later night, for the rest of the day', () => {
    const moved = { [saturday]: 4, [sunday]: -2 };
    const now = look(first(), moved, { forecastAt: 2 });
    expect(now.words).toEqual({
      title: 'Frost possible on the night of Sun 16 May',
      text: 'Down to about −2 °C. That is 4 nights away, so it may well change. Have fleece ready for the outdoor tomatoes in Bed 1. The forecast has changed: the night of Sat 15 May now looks milder, at about 4 °C.',
    });
    const again = look(now.seen, moved, { forecastAt: 2 });
    expect(again.news).toBeNull();
    expect(again.words).toEqual(now.words);
    expect(look(again.seen, moved, { forecastAt: 3 }).shift).toEqual(now.shift);
    expect(look(again.seen, moved, { on: '2027-05-13', forecastAt: 4 }).shift).toBeNull();
  });

  it('is told when a frost comes up sooner', () => {
    const now = look(first(), { [friday]: -1, [saturday]: -1 }, { forecastAt: 2 });
    expect(now.words?.text).toMatch(
      /The forecast has changed: the first frost was to be on the night of Sat 15 May\.$/,
    );
  });

  it('is told when no frost is left', () => {
    expect(look(first(), { [saturday]: 5 }, { forecastAt: 2 }).words).toEqual({
      title: 'Frost less likely on the night of Sat 15 May',
      text: 'The forecast has changed, from about −1 °C to about 5 °C. That is mild enough for what you have out.',
    });
    const seen = look(null, { [saturday]: 2 }, { forecastAt: 1 }).seen;
    expect(look(seen, { [saturday]: 2.4 }, { forecastAt: 2 }).words?.text).toBe(
      'The forecast has changed a little. At about 2 °C the night is now just mild enough for what you have out.',
    );
  });

  it('is told when cloud or wind keep the ground from freezing, at no higher a temperature', () => {
    const at = (cloudPct: number, forecastAt: number, seen: FrostSeen | null) => {
      const plot = records({ beds: [aBed('1')], plantings: [out] });
      const weather = forecast(today).map((day) =>
        day.date === saturday ? { ...day, night: { minC: 3, cloudPct, windKmh: 4 } } : day,
      );
      const view = outlook({ today, weather });
      const plantings = placePlantings(plot, view);
      const risks = frostRisks(plantings, view);
      return lookAtFrost(seen, { plantings, outlook: view, risks, plotAt: 1, forecastAt });
    };
    const { shift } = at(90, 2, at(5, 1, null).news);
    expect(shift && frostGoneWords(shift, today).text.replaceAll('\u00a0', ' ')).toBe(
      'The forecast has changed. It is still about 3 °C, but cloud or wind should keep the ground from freezing.',
    );
  });

  it('is told of tonight as well, also in the small hours', () => {
    const seen = look(null, { '2027-05-13': -1 }, { forecastAt: 1 }).seen;
    const mild = look(seen, {}, { forecastAt: 2 });
    expect(mild.words?.title).toBe('Frost less likely tonight');
    const night = look(seen, {}, { on: '2027-05-13', hour: 2, forecastAt: 2 });
    expect(night.words?.title).toBe('Frost less likely tonight');
  });

  it('is taken back when the frost is back', () => {
    const gone = look(first(), {}, { forecastAt: 2 }).seen;
    expect(look(gone, { [saturday]: -1 }, { forecastAt: 3 }).shift).toBeNull();
  });
});

describe('what is no change of the forecast', () => {
  it('is a first look, and a look at the same or an older one', () => {
    expect(look(null, { [saturday]: -1 }, { forecastAt: 1 }).shift).toBeNull();
    expect(look(first(), { [saturday]: -1 }, { forecastAt: 1 })).toMatchObject({
      news: null,
      shift: null,
    });
    expect(look(first(), {}, { forecastAt: 0 })).toMatchObject({ news: null, shift: null });
  });

  it('is a crop that has been cleared or covered', () => {
    const same = { [saturday]: -1 };
    expect(look(first(), same, { forecastAt: 2, isOut: false }).shift).toBeNull();
    const mild = look(null, { [saturday]: 1 }, { forecastAt: 1 }).seen;
    expect(look(mild, { [saturday]: 1.5 }, { forecastAt: 2, cover: 'fleece' }).shift).toBeNull();
    const sooner = look(first(), { [friday]: -1, [saturday]: -1 }, { forecastAt: 2 }).seen;
    expect(look(sooner, same, { forecastAt: 2, isOut: false }).shift).toBeNull();
  });

  it('is a crop that has just been planted, though an earlier frost harms it', () => {
    const minC = { [friday]: 1, [saturday]: -1 };
    const seen = look(null, minC, { forecastAt: 1, isOut: false }).seen;
    expect(look(seen, minC, { forecastAt: 2 }).shift).toBeNull();
  });

  it('is a night that has only now come within the week, or is over', () => {
    const eighth = '2027-05-20';
    const seen = look(null, {}, { forecastAt: 1 }).seen;
    const next = look(seen, { [eighth]: -1 }, { on: '2027-05-13', forecastAt: 1 });
    expect(next.shift).toBeNull();
    // It is remembered from then on, also without a newer forecast.
    expect(next.news?.nights).toEqual([{ date: eighth, tMinC: -1 }]);
    expect(look(first(), { [sunday]: -1 }, { on: '2027-05-16', forecastAt: 2 }).shift).toBeNull();
  });

  it('is a plot that has moved, or sits colder than was thought', () => {
    expect(look(first(), {}, { forecastAt: 2, plotAt: 2 }).shift).toBeNull();
  });
});
