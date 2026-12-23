/**
 * Fruit trees as a crop icon and as a young tree in a bed: apple, pear, plum, cherry. A domed
 * canopy in big soft lobes, lighter towards the sun, growing from a staked whip. Fruit in the
 * crop's colour at the last stage. Trees placed on the map as `Tree` objects are drawn larger and
 * by season: see `trees/canopy.ts`.
 */
import { defineGlyph } from '../core/glyph';
import { polar } from '../core/pen';

export const glyph = defineGlyph({
  key: 'tree',
  name: 'Tree',
  examples: 'Apple, pear, plum, cherry',
  accent: 'red',
  typicalCm: 300,
  paint(b) {
    const { rand, stage } = b;
    if (stage === 0) {
      b.caneShadow(20);
      b.sown('whip');
      return;
    }

    const reach = [0, 16, 30, 47, 47][stage] ?? 47;
    const tall = [0, 0.5, 0.7, 1, 1][stage] ?? 1;
    const lobes = stage === 1 ? 5 : 7;
    b.shadow(reach * 0.92, tall);
    b.fill('leafDeep', (p) => p.frill(0, 0, reach, reach * 0.8, lobes, b.turn, rand));
    b.fill('canopy', (p) =>
      p.frill(
        -reach * 0.1,
        -reach * 0.13,
        reach * 0.74,
        reach * 0.56,
        lobes - 2,
        b.turn + 25,
        rand,
      ),
    );
    b.fill('leafBright', (p) =>
      p.frill(-reach * 0.24, -reach * 0.3, reach * 0.36, reach * 0.24, 4, b.turn + 60, rand),
    );
    if (stage === 4) {
      b.stroke('accent', b.w('mid'), (p) => {
        for (const a of b.spread(6, 24, 15)) {
          p.dot(...polar(0, 0, a, reach * rand.range(0.3, 0.84)));
        }
      });
    }
    if (stage <= 2) {
      // The stake of a young tree.
      const [x, y] = polar(0, 0, b.turn, reach + 3);
      b.stroke('woodLight', b.w('light'), (p) => p.dot(x, y));
    }
  },
});
