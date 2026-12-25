import { describe, expect, it } from 'vitest';
import type { Amendment } from '@/domain/types';
import { testAmendment } from '@/test/growing';
import { choicesFor, kindsOf, usuals } from './kinds';
import { entryDetail, entryTitle } from './words';

const bare = {
  cover: 'open',
  mulch: 'none',
  hasGreenManure: false,
  loggedToday: new Set<Amendment['kind']>(),
} as const;
const labels = (bed: Parameters<typeof choicesFor>[0]) => choicesFor(bed).map((c) => c.label);

describe('what can be done to a bed', () => {
  it('leaves out what makes no sense on a bare bed', () => {
    expect(labels(bare)).toEqual([
      'Manured',
      'Composted',
      'Mulched',
      'Limed',
      'Fed',
      'Green manure sown',
      'Dug',
      'Weeded',
      'Covered',
      'pH tested',
    ]);
  });

  it('offers to take off what is on it, and to cut down what grows on it', () => {
    const offered = labels({ ...bare, cover: 'fleece', mulch: 'straw', hasGreenManure: true });
    expect(offered).toEqual(expect.arrayContaining(['Uncovered', 'Mulch removed']));
    expect(offered).toContain('Green manure cut down');
  });

  it('keeps offering what was logged today, so that it can be opened again', () => {
    expect(labels({ ...bare, loggedToday: new Set(['uncovered']) })).toContain('Uncovered');
  });

  it('counts forking as digging, and leaf mould as compost', () => {
    const forked = choicesFor(bare).find((choice) => kindsOf(choice).includes('forked'));
    expect(forked?.label).toBe('Dug');
    const composted = choicesFor(bare).find((choice) => kindsOf(choice).includes('leafmould'));
    expect(composted?.label).toBe('Composted');
  });

  it('only suggests answers of a kind that the choice stands for', () => {
    for (const choice of choicesFor(bare)) {
      for (const { entry } of usuals[choice.kind] ?? []) {
        expect(kindsOf(choice)).toContain(entry.kind);
      }
    }
  });
});

describe('a line of the ledger', () => {
  const line = (kind: Amendment['kind'], over: Partial<Amendment> = {}) =>
    testAmendment('Bed 3', kind, '2026-05-02', over);

  it('says what was done and when', () => {
    expect(entryTitle(line('manure'), '2026-06-15')).toBe('Manured on Sat 2 May');
  });

  it.each([
    [
      line('manure', { material: 'Horse manure', fresh: false, amount: '3 barrows' }),
      'Horse manure, well rotted, 3 barrows',
    ],
    [line('manure', { material: 'Well-rotted horse manure' }), 'Well-rotted horse manure'],
    [line('manure', { fresh: true }), 'Fresh'],
    [line('ph-test', { ph: 6.5 }), 'pH 6.5'],
    [line('covered', { cover: 'mesh' }), 'Mesh'],
    [line('mulch', { mulch: 'straw', amount: 'a bale' }), 'Straw, a bale'],
    [line('weeded'), ''],
  ])('says what is known of it: %#', (entry, words) => {
    expect(entryDetail(entry)).toBe(words);
  });
});
