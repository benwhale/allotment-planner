/**
 * A drawing is a short list of painted paths. Keeping it as data, not markup, means one drawing
 * can be written as an SVG symbol, rendered by React, painted on a canvas (`new Path2D(layer.d)`)
 * or checked by a test.
 */
import {
  ALPHA,
  type Alpha,
  type AlphaName,
  type ArtColour,
  DASH,
  type Dash,
  type DashName,
  type Paint,
  STROKE,
  type StrokeName,
  type StrokeWidth,
} from '../style';
import { Pen } from './pen';

/** One painted path. Strokes always have round caps and joins. */
export interface Layer {
  d: string;
  fill?: Paint;
  stroke?: Paint;
  width?: StrokeWidth;
  /** A dashed stroke has square ends, so that a wide one draws clean bars. */
  dash?: Dash;
  /** Left out when the layer is opaque. */
  alpha?: Alpha;
  /**
   * The ink line round a built thing. It has no width of its own: it is drawn `KEY_PX` wide on
   * screen however far the map is zoomed, with square corners.
   */
  key?: true;
  /** How many path commands `d` holds. */
  commands: number;
}

export interface Art {
  /** Left, top, width and height of the space the drawing is made for. Shadows may fall outside. */
  box: readonly [number, number, number, number];
  /** Bottom layer first. */
  layers: Layer[];
  /** The colour behind the `accent` paint, when the caller gave one. */
  accent?: string;
  /** What `accent` means when the caller gave none. */
  accentFallback: ArtColour;
  /**
   * How many of the first layers lie flat on the ground: shadows, a mound, disturbed soil. The
   * rest stand above it. The map lays the ground of every plant in a row before any plant, so
   * that no shadow or mound lands on a neighbour's leaves. Left out when a drawing is one piece.
   */
  groundLayers?: number;
}

/** A drawing as its two parts: what lies on the ground, and what stands above it. */
export function splitArt(art: Art): { ground: Art; standing: Art } {
  const { groundLayers = 0, ...rest } = art;
  return {
    ground: { ...rest, layers: art.layers.slice(0, groundLayers) },
    standing: { ...rest, layers: art.layers.slice(groundLayers) },
  };
}

/** Collects layers. Each call paints one path on top of what is already there. */
export class Canvas {
  readonly layers: Layer[] = [];

  fill(paint: Paint, draw: (pen: Pen) => void, alpha: AlphaName = 'full'): this {
    return this.add(draw, { fill: paint }, alpha);
  }

  stroke(
    paint: Paint,
    width: StrokeName,
    draw: (pen: Pen) => void,
    alpha: AlphaName = 'full',
  ): this {
    return this.add(draw, { stroke: paint, width: STROKE[width] }, alpha);
  }

  /** A stroke broken into bars across its path. */
  dashed(
    paint: Paint,
    width: StrokeName,
    dash: DashName,
    draw: (pen: Pen) => void,
    alpha: AlphaName = 'full',
  ): this {
    return this.add(draw, { stroke: paint, width: STROKE[width], dash: DASH[dash] }, alpha);
  }

  /** The ink line round a built thing, or along a ridge or a joint in it. */
  key(draw: (pen: Pen) => void): this {
    return this.add(draw, { stroke: 'key', key: true }, 'full');
  }

  private add(
    draw: (pen: Pen) => void,
    paint: Pick<Layer, 'fill' | 'stroke' | 'width' | 'dash' | 'key'>,
    alpha: AlphaName,
  ): this {
    const pen = new Pen();
    draw(pen);
    if (pen.commands > 0) {
      this.layers.push({
        d: pen.d,
        ...paint,
        ...(alpha === 'full' ? {} : { alpha: ALPHA[alpha] }),
        commands: pen.commands,
      });
    }
    return this;
  }
}

/** The number of path commands in a drawing: the measure of how heavy it is to render. */
export function commandCount(art: Art): number {
  return art.layers.reduce((sum, layer) => sum + layer.commands, 0);
}
