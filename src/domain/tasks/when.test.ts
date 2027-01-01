import { describe, expect, it } from 'vitest';
import { capital, formatAbout } from '../reasons/format';
import { doneAnswers, failedAnswers, startAnswers } from './when';

const today = '2027-07-04';
const window = { from: '2027-05-18', to: '2027-05-30' };

describe('roughly when something was done', () => {
  it('goes by parts of the months, each by a day that is called the same', () => {
    const answers = doneAnswers({ window }, today);
    expect(answers.map(({ label }) => label)).toEqual([
      ...['Mid May', 'Late May', 'Early Jun', 'Mid Jun'],
      ...['Late Jun', 'Early Jul', 'Can’t remember'],
    ]);
    for (const { label, date, isRough } of answers.slice(0, -1)) {
      expect(capital(formatAbout(date))).toBe(label);
      expect(date >= window.from && date <= today).toBe(true);
      expect(isRough).toBe(true);
    }
  });

  it('is not before what was done last', () => {
    const planting = { actual: { sowIndoors: '2027-06-12' }, plan: {} };
    const [first] = doneAnswers({ window }, today, planting);
    expect(first).toMatchObject({ label: 'Mid Jun', date: '2027-06-15' });
  });

  it('is exact only for a crop that failed today', () => {
    const [first, ...others] = failedAnswers(today, { actual: { plantOut: '2027-06-12' } });
    expect(first).toEqual({ id: 'today', label: 'Today', date: today, isRough: false });
    expect(others.map(({ label }) => label)).toEqual([...['Late Jun', 'Mid Jun']]);
    expect(others.every(({ isRough }) => isRough)).toBe(true);
  });
});

describe('roughly when something was started', () => {
  it('offers the two months up to today for what was done lately', () => {
    const answers = startAnswers(today, today);
    expect(answers.at(-1)).toMatchObject({ label: 'Early Jul', date: today, isRough: true });
    expect(answers.map(({ label }) => label)).toContain('Mid May');
    expect(answers.length).toBeLessThanOrEqual(7);
  });

  it('is around the guess for what has stood for long, with that among them', () => {
    const labels = startAnswers('2026-11-05', today).map(({ label }) => label);
    expect(labels).toContain('Early Nov');
    expect([labels[0], labels.at(-1)]).toEqual(['Early Oct', 'Early Dec']);
  });
});
