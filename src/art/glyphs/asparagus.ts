/**
 * Asparagus. Spears push up through a ridge of soil as dots with purple tips, each throwing a
 * thin shadow. Left to grow they open into a tall, airy fern, which yellows in autumn and
 * carries berries in the crop's colour.
 */
import { defineGlyph } from '../core/glyph';
import { type Pen, polar } from '../core/pen';
import { SUN } from '../style';

export const glyph = defineGlyph({
  key: 'asparagus',
  name: 'Asparagus',
  examples: 'Asparagus',
  accent: 'red',
  typicalCm: 60,
  paint(b) {
    const { rand, stage } = b;
    if (stage === 0) return void b.sown('crown');

    if (stage <= 2) {
      const spears = b
        .spread(stage === 1 ? 3 : 5, 22)
        .map((a) => polar(0, 0, a, rand.range(5, stage === 1 ? 12 : 20)));
      const height = stage === 1 ? 6 : 13;
      b.fill('earthLight', (p) => p.blob(-1, -1.4, stage === 1 ? 20 : 28, 7, 0.08, rand), 'veil');
      b.stroke(
        'shadow',
        b.w('light'),
        (p) => {
          for (const [x, y] of spears) p.line(x, y, x + SUN.x * height, y + SUN.y * height);
        },
        'soft',
      );
      b.stroke('leafLime', b.w('mid'), (p) => {
        for (const [x, y] of spears) p.dot(x, y);
      });
      b.stroke('purple', b.w('fine'), (p) => {
        for (const [x, y] of spears) p.dot(x - 0.5, y - 0.7);
      });
      return;
    }

    // The fern: fronds as rows of fine bars, over a soft haze of the same green.
    const autumn = stage === 4;
    const fronds = b.spread(autumn ? b.by(5, 6, 6) : b.by(6, 7, 8), 10).map((angle) => ({
      angle,
      length: 47 * rand.range(0.78, 1),
      bend: rand.around(0, 5),
    }));
    const draw = (p: Pen, from: number, to: number) => {
      for (const f of fronds) {
        const [x, y] = polar(0, 0, f.angle, f.length * from);
        const [tx, ty] = polar(0, 0, f.angle, f.length * to);
        p.arcTo(x, y, tx, ty, f.bend * (to - from));
      }
    };
    b.shadow(36, 1, 'ghost');
    b.fill(autumn ? 'oliveDeep' : 'leafDeep', (p) => p.ellipse(0, 0, 38, 33, b.turn), 'most');
    b.dashed(autumn ? 'straw' : 'leafLime', b.w('bold'), 'pinnae', (p) => draw(p, 0.2, 1));
    b.stroke(autumn ? 'olive' : 'leafBright', b.w('hair'), (p) => draw(p, 0, 1));
    if (autumn) {
      b.stroke('accent', b.w('fine'), (p) => {
        for (const a of b.spread(3, 30, 25)) p.dot(...polar(0, 0, a, rand.range(14, 34)));
      });
    }
  },
});
