/**
 * Green manures: phacelia, mustard, clover, field beans, grazing rye. Sown broadcast, so this is a
 * patch, not a plant: an even stipple that thickens to a carpet and then flowers in the crop's
 * colour. The marks reach the corners of the box, so patches laid edge to edge join up.
 */
import { defineGlyph } from '../core/glyph';

export const glyph = defineGlyph({
  key: 'green-manure',
  name: 'Green manure',
  examples: 'Phacelia, mustard, crimson clover, grazing rye',
  accent: 'blue',
  typicalCm: 50,
  paint(b) {
    const { rand, stage } = b;
    // A loose grid of places, each nudged, so the stipple is even without looking ruled.
    const grid = (cells: number) => {
      const step = 100 / cells;
      const places: { x: number; y: number; turn: number }[] = [];
      for (let row = 0; row < cells; row++) {
        for (let col = 0; col < cells; col++) {
          places.push({
            x: -50 + step * (col + 0.5 + (row % 2 ? 0.22 : -0.22)) + rand.around(0, step * 0.2),
            y: -50 + step * (row + 0.5) + rand.around(0, step * 0.2),
            turn: rand.range(0, 360),
          });
        }
      }
      return places;
    };

    if (stage === 0) {
      b.stroke('strawLight', b.w('fine'), (p) => {
        for (const s of grid(3)) p.dot(s.x, s.y);
      });
      return;
    }
    if (stage === 1) {
      b.stroke('leafBright', b.w('light'), (p) => {
        for (const s of grid(3)) p.ray(s.x, s.y, s.turn, 3);
      });
      return;
    }

    const marks = grid(stage === 2 ? 3 : 4);
    const dab = b.w(stage === 2 ? 'mid' : 'bold');
    const length = stage === 2 ? 6 : 8;
    if (stage >= 3) b.fill('leafDeep', (p) => p.rect(-50, -50, 100, 100), 'most');
    b.stroke('leaf', dab, (p) => {
      marks.forEach((s, i) => {
        if (i % 2 === 0) p.ray(s.x, s.y, s.turn, length);
      });
    });
    b.stroke(stage === 3 ? 'leafBright' : 'leafLime', dab, (p) => {
      marks.forEach((s, i) => {
        if (i % 2 === 1 && (stage < 4 || i % 4 === 1)) p.ray(s.x, s.y, s.turn, length);
      });
    });
    if (stage === 4) {
      b.stroke('accent', b.w('mid'), (p) => {
        marks.forEach((s, i) => {
          if (i % 4 === 3) p.dot(s.x, s.y);
        });
      });
    }
  },
});
