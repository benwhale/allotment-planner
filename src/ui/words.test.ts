import { describe, expect, it } from 'vitest';
import {
  formatAgo,
  formatDate,
  formatDay,
  formatLength,
  formatRange,
  formatRoughRange,
  formatSize,
} from './format';
import { explain } from './reasons';

const today = '2026-07-14';

describe('format', () => {
  it('writes lengths in the chosen unit', () => {
    expect(formatLength(340)).toBe('3.4 m');
    expect(formatLength(340, 'cm')).toBe('340 cm');
    expect(formatLength(340, 'ft')).toBe('11 ft 2 in');
    expect(formatLength(20, 'ft')).toBe('8 in');
    expect(formatLength(305, 'ft')).toBe('10 ft');
  });

  it('writes the size of a shape', () => {
    expect(formatSize({ type: 'rect', x: 0, y: 0, w: 120, h: 300, rotationDeg: 45 })).toBe(
      '1.2 × 3 m',
    );
    expect(formatSize({ type: 'circle', cx: 0, cy: 0, r: 90 })).toBe('1.8 m across');
  });

  it('writes dates as people say them', () => {
    expect(formatDay('2026-07-14', today)).toBe('Today');
    expect(formatDay('2026-07-13', today)).toBe('Yesterday');
    expect(formatDay('2026-07-16', today)).toBe('Thu 16 Jul');
    expect(formatDate('2027-01-02', today)).toBe('Sat 2 Jan 2027');
    expect(formatRange('2026-03-12', '2026-03-26')).toBe('12 to 26 Mar');
    expect(formatRange('2026-03-28', '2026-04-09')).toBe('28 Mar to 9 Apr');
    expect(formatRoughRange('2026-07-25', '2026-10-03')).toBe('late Jul to early Oct');
  });

  it('writes how long ago', () => {
    const hour = 3_600_000;
    expect(formatAgo(0, 1000)).toBe('just now');
    expect(formatAgo(0, hour)).toBe('1 hour ago');
    expect(formatAgo(0, 72 * hour)).toBe('3 days ago');
  });
});

describe('explain', () => {
  it('joins reasons into a sentence', () => {
    expect(
      explain(
        [
          { kind: 'rain', mm: 4, days: 8 },
          { kind: 'tree', treeId: 't', sharePct: 31.7 },
          { kind: 'watered', litres: 1, date: '2026-07-10' },
        ],
        today,
        { tree: () => 'apple tree' },
      ),
    ).toBe(
      '4 mm of rain in 8 days; apple tree roots add about 32% to what it needs; watered with 1 litre on Fri 10 Jul.',
    );
  });

  it('manages without names and with nothing to say', () => {
    expect(explain([], today)).toBe('');
    expect(explain([{ kind: 'drift', days: -9, plantingId: 'p' }], today)).toBe(
      'This planting is running about 9 days early.',
    );
  });
});
