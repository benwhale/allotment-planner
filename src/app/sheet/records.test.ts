import { expect, it } from 'vitest';
import type { Bed, Structure } from '../../domain/types';
import { applies } from './records';

const bed = { name: 'Bed 1' } as Bed;
const butt = { kind: 'waterbutt', name: 'Butt' } as Structure;
const shed = { kind: 'shed', name: 'Shed' } as Structure;

it('matches sections and actions to what they are about', () => {
  expect(applies({ appliesTo: 'bed' }, 'bed', bed)).toBe(true);
  expect(applies({ appliesTo: ['bed', 'tree'] }, 'structure', shed)).toBe(false);
  const forButts = {
    appliesTo: 'structure',
    onlyIf: (r) => 'kind' in r && r.kind === 'waterbutt',
  } satisfies Parameters<typeof applies>[0];
  expect(applies(forButts, 'structure', butt)).toBe(true);
  expect(applies(forButts, 'structure', shed)).toBe(false);
});
