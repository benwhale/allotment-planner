import { describe, expect, it } from 'vitest';
import { type Art, Canvas, commandCount, splitArt } from './art';

function sample(groundLayers?: number): Art {
  const canvas = new Canvas()
    .fill('earth', (p) => p.circle(0, 0, 30))
    .fill('shadow', (p) => p.circle(2, 3, 10), 'soft')
    .fill('leaf', (p) => p.spoon(0, 0, 0, 20, 6))
    .stroke('accent', 'mid', (p) => p.dot(0, 0));
  return {
    box: [-50, -50, 100, 100],
    layers: canvas.layers,
    accent: '#aa0000',
    accentFallback: 'orange',
    ...(groundLayers === undefined ? {} : { groundLayers }),
  };
}

describe('splitArt', () => {
  it('parts a drawing into what lies on the ground and what stands above it', () => {
    const art = sample(2);
    const { ground, standing } = splitArt(art);
    expect(ground.layers).toEqual(art.layers.slice(0, 2));
    expect(standing.layers).toEqual(art.layers.slice(2));
    expect(ground.layers.map((l) => l.fill)).toEqual(['earth', 'shadow']);
  });

  it('gives both parts the box and the crop colour of the whole', () => {
    const { ground, standing } = splitArt(sample(2));
    for (const part of [ground, standing]) {
      expect(part.box).toEqual([-50, -50, 100, 100]);
      expect(part.accent).toBe('#aa0000');
      expect(part.accentFallback).toBe('orange');
      // A part is one piece: it cannot be split again.
      expect(part.groundLayers).toBeUndefined();
    }
  });

  it('treats a drawing that names no ground as all standing', () => {
    const art = sample();
    const { ground, standing } = splitArt(art);
    expect(ground.layers).toEqual([]);
    expect(standing.layers).toEqual(art.layers);
  });

  it('loses nothing: the two parts hold every command of the whole', () => {
    const art = sample(1);
    const { ground, standing } = splitArt(art);
    expect(commandCount(ground) + commandCount(standing)).toBe(commandCount(art));
  });
});
