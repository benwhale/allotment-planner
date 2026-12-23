/**
 * Roots and umbellifers: carrot, parsnip, celeriac, turnip, radish. A feathery top, drawn as fine
 * fronds that fork, and the shoulder of the root as a disc in the crop's colour: orange, cream,
 * purple.
 */
import { defineGlyph } from '../core/glyph';
import { polar } from '../core/pen';

export const glyph = defineGlyph({
  key: 'root',
  name: 'Root',
  examples: 'Carrot, parsnip, turnip, radish, celeriac',
  accent: 'orange',
  typicalCm: 13,
  rowCm: 7,
  lastStage: 'ready',
  paint(b) {
    const { rand, stage } = b;
    if (stage === 0) return void b.sown('seeds');

    if (stage === 1) {
      // Two strap-like seed leaves, then the first cut leaf.
      b.stroke(
        'shadow',
        b.w('light'),
        (p) => p.ray(2, 2.8, b.turn, 12).ray(2, 2.8, b.turn + 180, 12),
        'soft',
      );
      b.stroke('leafBright', b.w('light'), (p) =>
        p.ray(0, 0, b.turn, 13).ray(0, 0, b.turn + 180, 13),
      );
      b.stroke('leaf', b.w('fine'), (p) => p.ray(0, 0, b.turn + 80, 8));
      return;
    }

    const reach = [0, 0, 31, 47, 49][stage] ?? 47;
    const fronds = b.spread(stage === 2 ? 5 : b.by(5, 6, stage === 4 ? 6 : 7), 10).map((angle) => ({
      angle,
      length: reach * rand.range(0.8, 1),
      fork: rand.range(0.48, 0.6),
      tines: rand.range(0.3, 0.4),
    }));
    const between = b.spread(stage === 2 ? 3 : stage === 4 ? b.by(2, 1, 0) : b.by(4, 2, 0), 14, 36);

    b.shadow(reach * 0.64, 0, 'ghost');
    // The stems, drawn in pairs through the crown.
    b.stroke('leafDeep', b.w('light'), (p) => {
      fronds.forEach((f, i) => {
        const [x, y] = polar(0, 0, f.angle, f.length);
        if (i % 2 === 0) p.moveTo(x, y).lineTo(0, 0);
        else p.lineTo(x, y);
      });
    });
    b.stroke('leafLime', b.w('fine'), (p) => {
      for (const f of fronds) {
        const [jx, jy] = polar(0, 0, f.angle, f.length * f.fork);
        p.polyline([
          polar(jx, jy, f.angle - 34, f.length * f.tines),
          [jx, jy],
          polar(jx, jy, f.angle + 34, f.length * f.tines),
        ]);
      }
      for (const a of between) p.ray(0, 0, a, reach * rand.range(0.45, 0.62));
    });
    // The shoulder of the root, standing proud of the soil when it is ready, with a pale edge so
    // that it reads in any colour.
    if (stage === 4) b.fill('cream', (p) => p.circle(0, 0, 17.5));
    if (stage >= 3) b.fill('accent', (p) => p.circle(0, 0, stage === 4 ? 14 : 6));
  },
});
