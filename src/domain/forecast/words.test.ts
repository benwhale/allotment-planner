import { describe, expect, it } from 'vitest';
import type { HarvestForecast, Observation, Planting } from '../types';
import { plotForecasts } from './plot';
import { cropNamed, grown, outlookOn, recordsOf, saw } from './test-season';
import { driftWords, forecastInFull, forecastInShort, growthSteps, whatWouldHelp } from './words';

const beans = grown('broad-bean', 'direct-sow', '2027-03-10');
const seasonOf = (today: string, observations: Observation[] = []) => {
  const all = plotForecasts(recordsOf({ plantings: [beans], observations }), outlookOn(today));
  const [one] = all.plantings;
  if (!one?.forecast) throw new Error('Nothing to forecast');
  return { one, forecast: one.forecast };
};
const crop = cropNamed('broad-bean');
const known = (over: Partial<HarvestForecast>): HarvestForecast => ({
  firstHarvest: { from: '2027-06-10', to: '2027-06-24' },
  likelyFirst: '2027-06-17',
  lastHarvest: { from: '2027-07-10', to: '2027-07-20' },
  driftDays: 0,
  status: 'on-track',
  confidence: 'medium',
  basis: [],
  ...over,
});

describe('a forecast in words', () => {
  it('gives a window and the likeliest week, never one date', () => {
    expect(forecastInShort(known({}), crop, '2027-05-01')).toBe(
      'Ready to pick about 10 to 24 Jun.',
    );
    expect(forecastInFull(known({}), crop, '2027-05-01')).toBe(
      'Ready to pick about 10 to 24 Jun, most likely the week of 14 Jun. That is 6 to 8 weeks away.',
    );
  });

  it('counts how far off it is as a range, and not from half a year ahead', () => {
    expect(forecastInFull(known({}), crop, '2027-06-05')).toMatch(/ That is 5 to 19 days away\.$/);
    expect(forecastInFull(known({}), crop, '2026-11-01')).toMatch(/the week of 14 Jun\.$/);
  });

  it('is no more exact than it is sure', () => {
    const guess = known({
      confidence: 'low',
      firstHarvest: { from: '2027-06-10', to: '2027-07-22' },
      likelyFirst: '2027-07-01',
    });
    expect(forecastInFull(guess, crop, '2027-05-01')).toBe(
      'Ready to pick about early Jun to late Jul, most likely early Jul. That is 6 to 12 weeks away.',
    );
  });

  it('speaks of now when it is time', () => {
    expect(forecastInFull(known({}), crop, '2027-06-12')).toBe(
      'Ready to pick between now and about 24 Jun.',
    );
    expect(forecastInFull(known({}), crop, '2027-06-28')).toBe('Ready to pick by now, or nearly.');
    const on = (date: string) => ({ from: date, to: date });
    expect(forecastInFull(known({ firstHarvest: on('2027-06-12') }), crop, '2027-06-12')).toBe(
      'Ready to pick about now.',
    );
    const basis = [{ kind: 'counted-since' as const, event: 'firstHarvest' as const, date: '' }];
    const picking = known({ firstHarvest: on('2027-06-12'), basis });
    expect(forecastInFull(picking, crop, '2027-06-28')).toBe(
      'Picking since Sat 12 Jun, until about mid Jul.',
    );
  });

  it('knows ready from picked, and picked from over', () => {
    const { planting } = seasonOf('2027-06-20').one;
    const at = (today: string, actual: Planting['actual'], seen: Observation[] = []) => {
      const row = { ...planting, actual: { ...planting.actual, ...actual } };
      const records = recordsOf({ plantings: [row], observations: seen });
      const forecast = plotForecasts(records, outlookOn(today)).of.get('broad-bean');
      return forecastInShort(forecast as HarvestForecast, crop, today);
    };
    const ready = saw('broad-bean', '2027-06-18', { readiness: 'ready' });
    expect(at('2027-06-20', {}, [ready])).toBe('Ready to pick since Fri 18 Jun.');
    const firstHarvest = '2027-06-18';
    expect(at('2027-06-20', { firstHarvest })).toMatch(/^Picking since Fri 18 Jun, until about/);
    expect(at('2027-07-20', { firstHarvest, lastHarvest: '2027-07-15' })).toBe(
      'Picked from Fri 18 Jun to Thu 15 Jul.',
    );
  });

  it('says the year of a harvest that is years off', () => {
    const later = known({ firstHarvest: { from: '2029-04-20', to: '2029-04-27' } });
    expect(forecastInShort(later, cropNamed('asparagus'), '2027-06-10')).toBe(
      'Ready to cut about 20 to 27 Apr 2029.',
    );
  });

  it('never names a week that begins before the window', () => {
    const narrow = known({
      firstHarvest: { from: '2027-04-20', to: '2027-04-28' },
      likelyFirst: '2027-04-23',
    });
    expect(forecastInFull(narrow, crop, '2027-03-01')).toMatch(
      /most likely the week of 20 Apr\. That is 7 to 8 weeks away\.$/,
    );
  });

  it('takes the season of what stays as it comes, noted or not', () => {
    const rhubarb = grown('rhubarb', 'plants', '2024-03-01');
    const berries = grown('strawberry', 'autumn-plants', '2025-08-20', {
      actual: { plantOut: '2025-08-20', firstHarvest: '2027-06-10' },
    });
    const { of } = plotForecasts(
      recordsOf({ plantings: [rhubarb, berries] }),
      outlookOn('2027-06-20'),
    );
    const say = (id: string) =>
      forecastInShort(of.get(id) as HarvestForecast, cropNamed(id), '2027-06-20');
    expect(say('rhubarb')).toMatch(/^In season, until about/);
    expect(say('strawberry')).toMatch(/^Picking since Thu 10 Jun, until about/);
  });

  it('says how late it is only when it is', () => {
    expect(driftWords(known({}), crop)).toBeNull();
    expect(driftWords(known({ status: 'late', driftDays: 10 }), crop)).toBe(
      'About 10 days later than the plan for the broad beans.',
    );
  });
});

describe('what there is to see', () => {
  it('starts with the seedlings of what was sown in its bed', () => {
    const { one } = seasonOf('2027-04-01');
    const steps = growthSteps(one, '2027-04-01');
    expect(steps.map(({ key }) => key)).toEqual([
      'germinated',
      'first-flower',
      'fruit-set',
      'pods-filling',
      'cropping-slowing',
    ]);
    expect(steps.filter(({ isNext }) => isNext).map(({ key }) => key)).toEqual(['germinated']);
  });

  it('looks for seedlings only for as long as they could still come up', () => {
    const { one } = seasonOf('2027-06-01');
    const next = growthSteps(one, '2027-06-01').find(({ isNext }) => isNext);
    expect(next?.key).toBe('pods-filling');
    const [first] = growthSteps(seasonOf('2027-03-11').one, '2027-03-11');
    expect(first).toMatchObject({ key: 'germinated', isNext: true });
    expect(first?.due && first.due.from < '2027-04-15').toBe(true);
  });

  it('knows what was seen, and what comes after it', () => {
    const { one } = seasonOf('2027-05-20', [
      saw('broad-bean', '2027-05-18', { milestone: 'first-flower' }),
    ]);
    const steps = growthSteps(one, '2027-05-20');
    expect(steps.find(({ key }) => key === 'first-flower')?.seenOn).toBe('2027-05-18');
    expect(steps.find(({ isNext }) => isNext)?.key).toBe('fruit-set');
    expect(whatWouldHelp(one, '2027-05-20')).toMatch(
      /^Look for this .*first small pods\. Noting it narrows this to about \d+ days\.$/,
    );
  });
});
