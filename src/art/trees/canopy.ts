/**
 * The canopy of a tree on the map, through the year. It is drawn in the same box as the `tree`
 * glyph, 100 units across with the trunk at the centre, and it has no shadow: the map shows a
 * canopy see-through, and a shadow seen through it would only muddy the beds beneath
 * (docs/02-design.md §5.2).
 */
import { type Art, Canvas } from '../core/art';
import { type Pen, polar } from '../core/pen';
import { rng } from '../core/rng';
import type { Paint } from '../style';

export const CANOPY_STATES = ['bare', 'blossom', 'leaf', 'fruit', 'autumn'] as const;
export type CanopyState = (typeof CANOPY_STATES)[number];

const NAMES: Record<CanopyState, string> = {
  bare: 'Bare',
  blossom: 'In blossom',
  leaf: 'In leaf',
  fruit: 'In fruit',
  autumn: 'Autumn',
};
export const canopyName = (state: CanopyState): string => NAMES[state];

/**
 * About which state a tree is in on a date (`YYYY-MM-DD`) in Britain. An evergreen is always in
 * leaf. A tree that bears no fruit, which is one with no `cropId`, has neither blossom nor fruit:
 * say so with `bears: false`.
 */
export function canopyStateOn(
  date: string,
  { evergreen = false, bears = true }: { evergreen?: boolean; bears?: boolean } = {},
): CanopyState {
  if (evergreen) return 'leaf';
  const at = Number(date.slice(5, 7)) * 100 + Number(date.slice(8, 10));
  if (at < 405 || at >= 1125) return 'bare';
  if (at >= 1015) return 'autumn';
  if (!bears) return 'leaf';
  if (at < 520) return 'blossom';
  return at < 810 ? 'leaf' : 'fruit';
}

/** Deep, middle and sunlit tones of the leaves. */
const LEAVES: Record<Exclude<CanopyState, 'bare'>, readonly [Paint, Paint, Paint]> = {
  blossom: ['leafDeep', 'canopy', 'blossom'],
  leaf: ['leafDeep', 'canopy', 'leafBright'],
  fruit: ['leafDeep', 'canopy', 'leafBright'],
  autumn: ['rust', 'orange', 'yellow'],
};

/** How far the lobes reach from the trunk, of the 50 units to the edge of the box. */
const REACH = 47;

/**
 * `accent` is the colour of the fruit. The same seed gives the same tree in every state, so that
 * one season follows another without the tree changing shape.
 */
export function drawCanopy(state: CanopyState, seed: number, accent?: string): Art {
  const c = new Canvas();
  const rand = rng(seed, 'canopy');
  const turn = rand.range(0, 360);
  // The scatter of flowers or fruit, and the lobes, are chosen before anything is drawn, so
  // that every state uses the same numbers.
  const spots = Array.from({ length: 9 }, (_, i) =>
    polar(0, 0, turn + i * 137.5, REACH * (0.25 + 0.6 * Math.sqrt((i + 0.5) / 9))),
  );
  const lobeRand = rng(seed, 'lobes');

  if (state === 'bare') {
    // Boughs from the trunk, each forking once.
    const boughs = Array.from({ length: 6 }, (_, i) => ({
      angle: turn + i * 60 + rand.around(0, 14),
      long: REACH * rand.range(0.62, 0.9),
      fork: rand.range(22, 36),
    }));
    // Each bough forks, and each fork ends in twigs, so that the crown is filled out.
    const forks = boughs.flatMap((b) => {
      const [x, y] = polar(0, 0, b.angle, b.long * 0.5);
      return [
        { x, y, angle: b.angle + b.fork, long: b.long * 0.42 },
        { x, y, angle: b.angle - b.fork, long: b.long * 0.34 },
      ];
    });
    const limbs = (p: Pen) => {
      for (const b of boughs) p.ray(0, 0, b.angle, b.long);
      for (const f of forks) p.ray(f.x, f.y, f.angle, f.long);
    };
    const twigs = (p: Pen) => {
      for (const b of boughs) {
        const [x, y] = polar(0, 0, b.angle, b.long * 0.8);
        p.ray(x, y, b.angle + 34, b.long * 0.2);
        p.ray(x, y, b.angle - 34, b.long * 0.2);
      }
      for (const f of forks) {
        const [x, y] = polar(f.x, f.y, f.angle, f.long * 0.6);
        p.ray(x, y, f.angle + 38, f.long * 0.45);
        p.ray(x, y, f.angle - 38, f.long * 0.45);
      }
    };
    // Dark wood with a pale line along it: one of the two shows on every soil and on grass.
    c.stroke('woodDeep', 'light', limbs);
    c.stroke('woodDeep', 'fine', twigs);
    c.stroke('woodLight', 'hair', (p) => {
      limbs(p);
      twigs(p);
    });
  } else {
    const [deep, mid, lit] = LEAVES[state];
    c.fill(deep, (p) => p.frill(0, 0, REACH, REACH * 0.8, 7, turn, lobeRand));
    c.fill(mid, (p) =>
      p.frill(-REACH * 0.1, -REACH * 0.13, REACH * 0.74, REACH * 0.56, 5, turn + 25, lobeRand),
    );
    c.fill(lit, (p) =>
      p.frill(-REACH * 0.24, -REACH * 0.3, REACH * 0.36, REACH * 0.24, 4, turn + 60, lobeRand),
    );
    if (state === 'blossom') {
      // The crown is pale with flowers, and sprays of them are scattered over the rest.
      c.stroke('blossom', 'mid', (p) => {
        for (const [x, y] of spots) p.dot(x, y);
      });
      c.stroke('pink', 'fine', (p) => {
        for (const [x, y] of spots.slice(0, 5)) p.dot(x + 4, y + 3);
      });
    }
    if (state === 'fruit') {
      // Each fruit is ringed in cream, so that a green apple shows on a green tree.
      c.stroke('cream', 'mid', (p) => {
        for (const [x, y] of spots.slice(0, 7)) p.dot(x, y);
      });
      c.stroke('accent', 'light', (p) => {
        for (const [x, y] of spots.slice(0, 7)) p.dot(x, y);
      });
    }
  }
  return {
    box: [-50, -50, 100, 100],
    layers: c.layers,
    ...(accent === undefined ? {} : { accent }),
    accentFallback: 'red',
  };
}
