import { expect, it } from 'vitest';
import type { Bed, Structure } from '../../domain/types';
import { applies } from './records';

const bed = { name: 'Bed 1' } as Bed;
const butt = { kind: 'waterbutt', name: 'Butt' } as Structure;
const shed = { kind: 'shed', name: 'Shed' } as Structure;

it('matches sections and actions to what they are about', () => {
  expect(applies({ appliesTo: 'bed' }, 'bed', bed, 'view')).toBe(true);
  expect(applies({ appliesTo: ['bed', 'tree'] }, 'structure', shed, 'view')).toBe(false);
  const forButts = {
    appliesTo: 'structure',
    onlyIf: (r) => 'kind' in r && r.kind === 'waterbutt',
  } satisfies Parameters<typeof applies>[0];
  expect(applies(forButts, 'structure', butt, 'view')).toBe(true);
  expect(applies(forButts, 'structure', shed, 'view')).toBe(false);
});

it('keeps looking at the plot and editing it apart', () => {
  const size = { appliesTo: 'bed', mode: 'edit' } as const;
  expect(applies(size, 'bed', bed, 'edit')).toBe(true);
  expect(applies(size, 'bed', bed, 'view')).toBe(false);
  expect(applies({ appliesTo: 'bed' }, 'bed', bed, 'edit')).toBe(false);
});

it('has nothing about today on another day, unless that is asked for', () => {
  expect(applies({ appliesTo: 'bed' }, 'bed', bed, 'date')).toBe(false);
  const both = { appliesTo: 'bed', mode: ['view', 'date'] } as const;
  const modes = ['view', 'date', 'edit'] as const;
  expect(modes.map((mode) => applies(both, 'bed', bed, mode))).toEqual([true, true, false]);
});
