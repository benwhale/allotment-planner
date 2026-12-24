import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { drawStructure } from '../art';
import { isDetailedAt, WorldNodeView } from './NodeView';
import type { ArtNode, MapTurn, ShapeNode } from './types';

const shape = { type: 'rect', x: 0, y: 0, w: 240, h: 180, rotationDeg: 30 } as const;
const marks: ShapeNode = {
  key: 'bed:1:marks:soil',
  band: 'beds',
  type: 'shape',
  shape,
  fill: 'url(#art-soil)',
  minZoom: 0.2,
};
const draw = (node: ShapeNode | ArtNode, turn: MapTurn, zoom = 1) =>
  render(
    <svg role="img" aria-label="Map">
      <WorldNodeView node={node} isDetailed={isDetailedAt(node, zoom)} turn={turn} plotClip="c" />
    </svg>,
  ).container;

describe('WorldNodeView', () => {
  it('leaves the marks of a texture out while the plot is far off', () => {
    expect(draw(marks, 0, 0.15).querySelector('path')).toBeNull();
    expect(draw(marks, 0, 0.2).querySelector('path')?.getAttribute('fill')).toBe('url(#art-soil)');
    const { minZoom: _, ...plain } = marks;
    expect(draw(plain, 0, 0.01).querySelector('path')).not.toBeNull();
  });

  it('lays a built thing as its footprint lies, with the drawing made for the turn', () => {
    const look = { kind: 'shed', shape } as const;
    const art = {
      0: drawStructure(look, 0),
      90: drawStructure(look, 90),
      180: drawStructure(look, 180),
      270: drawStructure(look, 270),
    };
    const shed: ArtNode = {
      key: 'structure:1',
      band: 'structures',
      type: 'art',
      art,
      at: { x: 120, y: 90 },
      widthCm: 240,
      turnDeg: 30,
    };
    const level = draw(shed, 0).querySelector('g');
    expect(level?.getAttribute('transform')).toBe('translate(120 90) rotate(30) scale(1)');
    const turned = draw(shed, 180).querySelector('g');
    expect(turned?.getAttribute('transform')).toBe('translate(120 90) rotate(30) scale(1)');
    const lit = (g: Element | null | undefined) =>
      g?.querySelectorAll('path')[1]?.getAttribute('d');
    expect(lit(turned)).toBe(art[180].layers[1]?.d);
    expect(lit(turned)).not.toBe(lit(level));
    expect(level?.querySelector('.art-key')).not.toBeNull();
  });

  it('keeps a drawing with no turn of its own upright as it is seen', () => {
    const tree: ArtNode = {
      key: 'tree:1',
      band: 'trees',
      type: 'art',
      art: drawStructure({ kind: 'stump', shape: { type: 'circle', cx: 0, cy: 0, r: 50 } }),
      at: { x: 10, y: 20 },
      widthCm: 200,
    };
    expect(draw(tree, 90).querySelector('g')?.getAttribute('transform')).toBe(
      'translate(10 20) rotate(-90) scale(2)',
    );
  });
});
