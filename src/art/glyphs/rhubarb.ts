/**
 * Rhubarb. Huge heart-shaped leaves on thick stalks in the crop's colour, which run on into the
 * leaf as its midrib. In spring it comes up as crumpled knuckles of yellow-green; left alone it
 * throws a cream flower plume from the crown.
 */
import { defineGlyph } from '../core/glyph';
import { type Pen, polar } from '../core/pen';

export const glyph = defineGlyph({
  key: 'rhubarb',
  name: 'Rhubarb',
  examples: 'Rhubarb',
  accent: 'rhubarb',
  typicalCm: 100,
  rowCm: 90,
  lastStage: 'over',
  picked: 3,
  paint(b) {
    const { rand, stage } = b;
    if (stage === 0) return void b.sown('crown');

    const reach = [0, 17, 33, 49, 49][stage] ?? 49;
    const count = [0, 3, 4, 5, 5][stage] ?? 5;
    const leaves = b.spread(count, 10).map((angle) => ({
      angle,
      from: reach * rand.range(0.26, 0.32),
      length: reach * rand.range(0.66, 0.74),
      lean: rand.around(0, 4),
    }));
    const leaf = (p: Pen, l: (typeof leaves)[number]) => {
      const [x, y] = polar(0, 0, l.angle, l.from);
      p.heart(x, y, l.angle, l.length, l.length * 0.92, l.lean);
    };
    const stalk = b.w(stage === 1 ? 'light' : 'mid');

    b.shadow(reach * 0.84);
    if (stage === 1) {
      // Spring knuckles: stubby stalks and small leaves still crumpled and pale.
      b.fill('woodDeep', (p) => p.blob(0, 0, 8, 5, 0.2, rand));
      b.stroke('accent', stalk, (p) => {
        for (const l of leaves) p.ray(0, 0, l.angle, l.from + 2);
      });
      b.fill('leafLime', (p) => {
        for (const l of leaves) leaf(p, l);
      });
      return;
    }

    b.fill('leafDeep', (p) => {
      for (const l of leaves) if (!b.lit(l.angle)) leaf(p, l);
    });
    b.fill('leaf', (p) => {
      for (const l of leaves) if (b.lit(l.angle)) leaf(p, l);
    });
    // The veins that fan from where the stalk joins, on the leaves that catch the light.
    let veined = 0;
    b.stroke('leafBright', b.w('hair'), (p) => {
      for (const l of leaves) {
        if (stage === 4 && (!b.lit(l.angle) || ++veined > 3)) continue;
        const [x, y] = polar(0, 0, l.angle, l.from + 2);
        p.polyline([
          polar(x, y, l.angle - 50, l.length * 0.5),
          [x, y],
          polar(x, y, l.angle + 50, l.length * 0.5),
        ]);
      }
    });
    // Stalks, drawn in pairs through the crown.
    b.stroke('accent', stalk, (p) => {
      leaves.forEach((l, i) => {
        const [x, y] = polar(0, 0, l.angle, l.from + l.length * 0.5);
        if (i % 2 === 0) p.moveTo(x, y).lineTo(0, 0);
        else p.lineTo(x, y);
      });
    });
    if (stage === 4) b.fill('cream', (p) => p.frill(0, 0, 13, 8.5, 5, b.turn, rand));
  },
});
