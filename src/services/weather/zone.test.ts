import { describe, expect, it } from 'vitest';
import { localTimeIn } from './zone';

describe('localTimeIn', () => {
  const london = localTimeIn('Europe/London');
  const at = (iso: string) => {
    const { date, hour } = london(Date.parse(iso));
    return `${date} ${hour}`;
  };

  it('follows the clocks in spring and autumn, on the day itself too', () => {
    expect(at('2027-01-10T08:00:00Z')).toBe('2027-01-10 8');
    expect(at('2027-07-10T08:00:00Z')).toBe('2027-07-10 9');
    expect(at('2027-03-28T00:30:00Z')).toBe('2027-03-28 0');
    expect(at('2027-03-28T01:00:00Z')).toBe('2027-03-28 2');
    expect(at('2026-10-25T00:00:00Z')).toBe('2026-10-25 1');
    expect(at('2026-10-25T01:00:00Z')).toBe('2026-10-25 1');
    expect(at('2026-10-25T02:00:00Z')).toBe('2026-10-25 2');
  });

  it('moves the date near midnight', () => {
    expect(at('2027-07-10T23:15:00Z')).toBe('2027-07-11 0');
  });

  it('copes with zones that are not whole hours from UTC', () => {
    expect(localTimeIn('Asia/Kolkata')(Date.parse('2027-01-10T18:45:00Z'))).toEqual({
      date: '2027-01-11',
      hour: 0,
    });
  });
});
