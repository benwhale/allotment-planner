/**
 * A texture is a small square of printed marks that repeats without a visible join, measured in
 * centimetres like everything else on the map (docs/02-design.md §5.2). It holds marks only: a few
 * of them, opaque, in a second tone. The colour beneath is a flat fill of the texture's `base`,
 * drawn by whoever uses it. That keeps a tile cheap, lets a bed's tone change with its water
 * without a second tile, and makes "textures off" a matter of leaving the marks out.
 */
import { type Art, Canvas } from '../core/art';
import { type Pen, polar } from '../core/pen';
import { type Rng, rng } from '../core/rng';
import { DASH, type Paint, STROKE, type StrokeName } from '../style';

/** What may lie under a texture: one of our colours or a map token, never a crop's accent. */
export type BasePaint = Exclude<Paint, 'accent'>;

export interface TextureDef<Key extends string> {
  key: Key;
  /** What it is called in the gallery. */
  name: string;
  /** The flat colour that the marks are made to be seen on. */
  base: BasePaint;
  /** The width and height of one tile, in centimetres. */
  sizeCm: number;
  paint(tile: Tile): void;
}

export interface Texture<Key extends string = string> extends Omit<TextureDef<Key>, 'paint'> {
  /** The marks of one tile. Its box is the tile, from 0,0. */
  readonly art: Art;
}

export interface Place {
  x: number;
  y: number;
  /** A direction for the mark, in degrees. */
  turn: number;
  /** A number from 0 to 1, for choosing between kinds of mark. */
  pick: number;
}

type Span = readonly [min: number, max: number];

export class Tile extends Canvas {
  readonly rand: Rng;

  constructor(
    readonly size: number,
    key: string,
  ) {
    super();
    this.rand = rng(1, key);
  }

  /**
   * Places on a loose grid, each nudged off it: an even scatter with no clumps or bald patches,
   * which are what the eye picks out when a tile repeats. `keep` thins them at random.
   */
  places(cells: number, keep = 1, jitter = 0.38): Place[] {
    const step = this.size / cells;
    const found: Place[] = [];
    for (let row = 0; row < cells; row++) {
      for (let col = 0; col < cells; col++) {
        const place = {
          x: step * (col + 0.5 + (row % 2 ? 0.25 : -0.25) + this.rand.around(0, jitter)),
          y: step * (row + 0.5 + this.rand.around(0, jitter)),
          turn: this.rand.range(0, 360),
          pick: this.rand(),
        };
        if (this.rand() < keep) found.push(place);
      }
    }
    return found;
  }

  /**
   * Draws a mark at a place, and again one tile away wherever it would cross an edge, so that it
   * carries on at the far side. `reach` is how far the mark extends from its place.
   */
  wrapped(x: number, y: number, reach: number, draw: (x: number, y: number) => void): void {
    const home = (value: number) => ((value % this.size) + this.size) % this.size;
    const [hx, hy] = [home(x), home(y)];
    for (const dx of [0, -this.size, this.size]) {
      for (const dy of [0, -this.size, this.size]) {
        const [px, py] = [hx + dx, hy + dy];
        if (px > -reach && px < this.size + reach && py > -reach && py < this.size + reach) {
          draw(px, py);
        }
      }
    }
  }

  /** Round dabs the width of the stroke: crumbs, pebbles, clods. */
  dots(paint: Paint, width: StrokeName, cells: number, keep = 1): this {
    const places = this.places(cells, keep);
    return this.stroke(paint, width, (p) => {
      for (const at of places) {
        this.wrapped(at.x, at.y, STROKE[width] / 2 + 0.2, (x, y) => p.dot(x, y));
      }
    });
  }

  /** Short straight strokes lying every way: straw, chips of wood. */
  dashes(paint: Paint, width: StrokeName, cells: number, length: Span, keep = 1): this {
    const places = this.places(cells, keep);
    return this.stroke(paint, width, (p) => {
      for (const at of places) {
        const long = this.rand.range(length[0], length[1]);
        this.wrapped(at.x, at.y, long / 2 + STROKE[width] / 2, (x, y) => {
          const [ax, ay] = polar(x, y, at.turn, -long / 2);
          const [bx, by] = polar(x, y, at.turn, long / 2);
          p.line(ax, ay, bx, by);
        });
      }
    });
  }

  /** Marks of your own at scattered places, wrapped across the edges. */
  marks(
    paint: Paint,
    width: StrokeName,
    places: readonly Place[],
    reach: number,
    draw: (pen: Pen, at: Place) => void,
  ): this {
    return this.stroke(paint, width, (p) => {
      for (const at of places) {
        this.wrapped(at.x, at.y, reach, (x, y) => draw(p, { ...at, x, y }));
      }
    });
  }

  /**
   * Straight lines right across the tile, `pitch` apart, which meet themselves at every edge. At
   * `slant` 0 they run level, at 90 upright, and at 45 or 135 on the diagonal.
   */
  ruled(
    paint: Paint,
    width: StrokeName,
    pitch: number,
    slant: 0 | 45 | 90 | 135,
    dash?: 'stitch',
  ): this {
    const over = 2;
    const draw = (p: Pen) => {
      // Lines on the diagonal are `pitch` apart measured square to them, so that a net of them
      // has the same mesh as a level one. The pitch along the edge is kept a whole share of it.
      const count = Math.max(1, Math.round(this.size / (slant % 90 ? pitch * Math.SQRT2 : pitch)));
      const step = this.size / count;
      for (let i = 0; i < count * 2; i++) {
        const at = step * (i + 0.5);
        // Every other row of stitches starts half a stitch along, as in sewing.
        const lead = dash && i % 2 ? over + (DASH[dash][0] + DASH[dash][1]) / 2 : over;
        if (slant === 0 && i < count) p.line(-lead, at, this.size + over, at);
        if (slant === 90 && i < count) p.line(at, -over, at, this.size + over);
        if (slant === 45) p.line(at + over, -over, at - this.size - over, this.size + over);
        if (slant === 135) {
          p.line(at - this.size - over, -over, at + over, this.size + over);
        }
      }
    };
    return dash ? this.dashed(paint, width, dash, draw) : this.stroke(paint, width, draw);
  }
}

export function defineTexture<Key extends string>(def: TextureDef<Key>): Texture<Key> {
  const { paint, ...about } = def;
  let art: Art | undefined;
  return {
    ...about,
    // Drawn the first time it is asked for, then kept: a texture never changes.
    get art() {
      if (!art) {
        const tile = new Tile(def.sizeCm, def.key);
        paint(tile);
        art = {
          box: [0, 0, def.sizeCm, def.sizeCm],
          layers: tile.layers,
          accentFallback: 'leafLime',
        };
      }
      return art;
    },
  };
}
